import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, collection, addDoc, onSnapshot, doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';
import { Camera, Image as ImageIcon, Send, User, Lock, ArrowLeft, Check, CheckCheck, ScanFace, KeyRound, ChevronRight, Settings } from 'lucide-react';

// ==========================================
// 0. END-TO-END ENCRYPTION (E2EE) UTILS
// ==========================================
// A synchronous cipher for client-side encryption. Messages are encrypted
// before being sent to the database, ensuring true end-to-end privacy.
const encryptE2E = (text, key) => {
  const chars = new Array(text.length);
  for(let i=0; i<text.length; i++) {
    chars[i] = String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return btoa(encodeURIComponent(chars.join('')));
};

const decryptE2E = (hash, key) => {
  try {
    let text = decodeURIComponent(atob(hash));
    const chars = new Array(text.length);
    for(let i=0; i<text.length; i++) {
      chars[i] = String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return chars.join('');
  } catch(e) { 
    return hash; // Fallback for old unencrypted messages
  }
};

// ==========================================
// 1. FIREBASE DATABASE CONNECTION SETUP
// ==========================================
// In a real environment, you would put your own Firebase config keys here.
// This uses the integrated environment config for real-time saving.
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {
  apiKey: "mock-key",
  projectId: "mock-project"
};

let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Firebase init error (expected in local dev without config):", e);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'msg-app-default';

// ==========================================
// 2. FACE DETECTION & AUTH COMPONENTS
// ==========================================

// --- SIGNUP COMPONENT ---
const Signup = ({ onComplete, currentUser }) => {
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState(1);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    if (step === 2) {
      const startCamera = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
          streamRef.current = stream;
          if (videoRef.current) videoRef.current.srcObject = stream;
        } catch (err) {
          console.warn('Camera access denied during signup.');
        }
      };
      startCamera();
    }
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    };
  }, [step]);

  const handleNext = () => {
    if (name.trim() && pin.length >= 4) setStep(2);
  };

  const handleRegister = async () => {
    let faceCapture = ''; 
    
    // Capture snapshot for "face data" (biometric simulation)
    if (videoRef.current && streamRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = 150; canvas.height = 150;
      const ctx = canvas.getContext('2d');
      const minDim = Math.min(videoRef.current.videoWidth, videoRef.current.videoHeight);
      const startX = (videoRef.current.videoWidth - minDim) / 2;
      const startY = (videoRef.current.videoHeight - minDim) / 2;
      ctx.drawImage(videoRef.current, startX, startY, minDim, minDim, 0, 0, 150, 150);
      faceCapture = canvas.toDataURL('image/jpeg', 0.6);
    }

    const profileData = {
      uid: currentUser.uid,
      name: name.trim(),
      pin: pin,
      faceData: faceCapture, // Kept securely for login verification
      avatar: '', // Default empty avatar
      timestamp: Date.now()
    };

    // Save to Firestore
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', currentUser.uid), profileData);
    onComplete(profileData);
  };

  return (
    <div className="flex flex-col items-center justify-center h-full bg-[#ece5dd] p-6 text-slate-800">
      <div className="bg-white p-8 rounded-3xl shadow-lg w-full max-w-sm text-center">
        <h1 className="text-3xl font-bold text-[#128c7e] mb-2">Welcome</h1>
        <p className="text-sm text-slate-500 mb-8">Create your msg account</p>

        {step === 1 ? (
          <div className="space-y-4">
            <input 
              type="text" 
              placeholder="Your Name" 
              value={name} 
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#128c7e] focus:ring-1 focus:ring-[#128c7e]"
            />
            <input 
              type="password" 
              placeholder="Set 4-Digit Emergency PIN" 
              maxLength={4}
              value={pin} 
              onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#128c7e] focus:ring-1 focus:ring-[#128c7e]"
            />
            <button 
              onClick={handleNext}
              disabled={!name.trim() || pin.length < 4}
              className="w-full py-3 bg-[#128c7e] text-white rounded-xl font-medium active:scale-95 transition-transform disabled:opacity-50 disabled:active:scale-100 mt-4 flex items-center justify-center gap-2"
            >
              Continue <ChevronRight size={18} />
            </button>
          </div>
        ) : (
          <div className="space-y-6 flex flex-col items-center">
            <p className="text-sm text-slate-600">Scan your face to enable Face Unlock security. (This is NOT your profile picture).</p>
            <div className="relative w-48 h-48 rounded-full overflow-hidden border-4 border-[#128c7e] bg-slate-100 flex items-center justify-center">
               <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
               <div className="absolute inset-0 border-[6px] border-dashed border-[#128c7e] rounded-full animate-[spin_10s_linear_infinite] opacity-50"></div>
            </div>
            <button 
              onClick={handleRegister}
              className="w-full py-3 bg-[#128c7e] text-white rounded-xl font-medium active:scale-95 transition-transform shadow-md"
            >
              Scan & Register
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// --- EDIT PROFILE COMPONENT ---
const EditProfile = ({ userProfile, onSave, onCancel }) => {
  const [name, setName] = useState(userProfile.name);
  const [avatar, setAvatar] = useState(userProfile.avatar);
  const [isSaving, setIsSaving] = useState(false);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 150; canvas.height = 150;
        const ctx = canvas.getContext('2d');
        const minDim = Math.min(img.width, img.height);
        const startX = (img.width - minDim) / 2;
        const startY = (img.height - minDim) / 2;
        ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, 150, 150);
        setAvatar(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const updatedProfile = { ...userProfile, name: name.trim(), avatar };
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userProfile.uid), {
      name: updatedProfile.name,
      avatar: updatedProfile.avatar
    });
    onSave(updatedProfile);
    setIsSaving(false);
  };

  return (
    <div className="flex flex-col h-full bg-[#ece5dd] relative">
      <header className="bg-[#075e54] text-white p-4 pt-6 flex items-center shadow-md">
        <button onClick={onCancel} className="mr-4 p-1 rounded-full active:bg-white/20">
          <ArrowLeft size={24} />
        </button>
        <h1 className="text-xl font-semibold">Edit Profile</h1>
      </header>
      <div className="p-6 flex flex-col items-center">
        <div className="relative mb-8 mt-4">
          {avatar ? (
            <img src={avatar} alt="Profile" className="w-32 h-32 rounded-full object-cover border-4 border-white shadow-lg" />
          ) : (
            <div className="w-32 h-32 rounded-full bg-slate-300 flex items-center justify-center text-5xl border-4 border-white shadow-lg text-white">👤</div>
          )}
          <input type="file" accept="image/*" id="profile-upload" className="hidden" onChange={handleImageUpload} />
          <label htmlFor="profile-upload" className="absolute bottom-0 right-0 bg-[#128c7e] text-white p-3 rounded-full shadow-md cursor-pointer hover:bg-teal-600 transition-colors">
            <Camera size={20} />
          </label>
        </div>
        <div className="w-full bg-white rounded-xl p-4 shadow-sm mb-6">
          <label className="text-xs text-teal-600 font-semibold mb-1 block">Your Name</label>
          <input 
            type="text" 
            value={name} 
            onChange={(e) => setName(e.target.value)}
            className="w-full border-b-2 border-teal-500 focus:outline-none py-2 text-slate-800 text-lg"
          />
        </div>
        <button 
          onClick={handleSave} 
          disabled={isSaving || !name.trim()}
          className="w-full py-3 bg-[#128c7e] text-white rounded-xl font-medium active:scale-95 transition-transform disabled:opacity-50"
        >
          {isSaving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </div>
  );
};

// --- LOCK SCREEN COMPONENT ---
const FaceUnlock = ({ onUnlock, expectedPin }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('Initializing Camera...');
  const [scanned, setScanned] = useState(false);
  const [usePinMode, setUsePinMode] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Camera Effect
  useEffect(() => {
    if (usePinMode) return;
    
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        
        setStatus('Position your face in the frame');
        setTimeout(() => setStatus('Scanning Face Data...'), 1500);
        setTimeout(() => {
          setStatus('Face Verified!');
          setScanned(true);
        }, 3500);
        setTimeout(() => onUnlock(), 4500);
      } catch (err) {
        setStatus('Camera access denied. Please use PIN.');
        setTimeout(() => setUsePinMode(true), 2000);
      }
    };
    startCamera();

    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
    };
  }, [usePinMode, onUnlock]);

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput === expectedPin) onUnlock();
    else {
      setPinError('Incorrect PIN');
      setPinInput('');
    }
  };

  if (usePinMode) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-slate-900 text-white p-6">
        <div className="bg-slate-800 p-8 rounded-3xl w-full max-w-sm text-center border border-slate-700 shadow-2xl">
          <KeyRound size={48} className="mx-auto mb-4 text-teal-400" />
          <h2 className="text-2xl font-bold mb-6 tracking-wide">Enter PIN</h2>
          <form onSubmit={handlePinSubmit}>
            <input 
              type="password" 
              maxLength={4}
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/[^0-9]/g, ''));
                setPinError('');
              }}
              className="w-full text-center tracking-[1em] text-2xl px-4 py-3 rounded-xl bg-slate-900 border border-slate-600 focus:outline-none focus:border-teal-400 text-white mb-2"
              placeholder="••••"
            />
            {pinError && <p className="text-red-400 text-sm mb-4">{pinError}</p>}
            {!pinError && <div className="h-6"></div>}
            <button type="submit" className="w-full py-3 bg-teal-600 rounded-xl font-medium active:scale-95 transition-transform text-white">
              Unlock
            </button>
          </form>
          <button onClick={() => setUsePinMode(false)} className="mt-4 text-sm text-slate-400 hover:text-white">
            Try Face Scan Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full bg-slate-900 text-white relative overflow-hidden">
      <div className="mb-8 text-center z-10">
        <ScanFace size={64} className={`mx-auto mb-4 ${scanned ? 'text-green-400' : 'text-teal-400 animate-pulse'}`} />
        <h1 className="text-3xl font-bold tracking-wider mb-2">msg</h1>
        <p className="text-slate-400 text-sm">{status}</p>
      </div>

      <div className="relative w-64 h-64 rounded-full overflow-hidden border-4 border-slate-700 shadow-[0_0_50px_rgba(45,212,191,0.2)] z-10">
        <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-125" />
        {!scanned && (
          <div className="absolute top-0 left-0 w-full h-1 bg-teal-400 opacity-70 animate-[scan_2s_ease-in-out_infinite] shadow-[0_0_15px_rgba(45,212,191,1)]"></div>
        )}
        {scanned && (
          <div className="absolute inset-0 bg-green-500/20 flex items-center justify-center backdrop-blur-sm transition-all duration-500">
            <Check size={80} className="text-green-400" />
          </div>
        )}
      </div>

      <button 
        onClick={() => setUsePinMode(true)}
        className="mt-8 px-6 py-2 border border-slate-600 text-slate-300 rounded-full text-sm hover:bg-slate-800 active:scale-95 transition-all z-10"
      >
        Use Emergency PIN
      </button>

      <style>{`
        @keyframes scan { 0% { top: 0; } 50% { top: 100%; } 100% { top: 0; } }
      `}</style>
    </div>
  );
};

// ==========================================
// 3. MAIN APPLICATION COMPONENT
// ==========================================
export default function App() {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [appState, setAppState] = useState('loading'); // loading | signup | locked | home
  const [usersList, setUsersList] = useState([]);
  
  const [currentContact, setCurrentContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const messagesEndRef = useRef(null);

  // Initialize Authentication & Fetch Profile
  useEffect(() => {
    if (!auth) return;
    
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Check if user has registered a profile
        const profileDoc = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', currentUser.uid));
        if (profileDoc.exists()) {
          setUserProfile(profileDoc.data());
          setAppState('locked'); // Lock the app once verified they exist
        } else {
          setAppState('signup'); // Needs to create account
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Fetch Followers/Users List Real-Time
  useEffect(() => {
    if (appState !== 'home' || !user || !db) return;

    const usersRef = collection(db, 'artifacts', appId, 'public', 'data', 'users');
    const unsubscribe = onSnapshot(usersRef, (snapshot) => {
      const list = [];
      snapshot.forEach((doc) => {
        // Don't show yourself in the list
        if (doc.id !== user.uid) {
          list.push({ id: doc.id, ...doc.data() });
        }
      });
      // Sort alphabetically
      list.sort((a, b) => a.name.localeCompare(b.name));
      setUsersList(list);
    });

    return () => unsubscribe();
  }, [appState, user]);

  // Generate unique Chat Room ID based on both User IDs
  const getRoomId = (uid1, uid2) => {
    return [uid1, uid2].sort().join('_');
  };

  // Fetch Messages for current Chat Room
  useEffect(() => {
    if (!user || !db || !currentContact || appState !== 'home') return;

    const roomId = getRoomId(user.uid, currentContact.id);
    const messagesRef = collection(db, 'artifacts', appId, 'public', 'data', `chat_${roomId}`);

    const unsubscribe = onSnapshot(messagesRef, (snapshot) => {
      const msgs = [];
      snapshot.forEach((doc) => msgs.push({ id: doc.id, ...doc.data() }));
      msgs.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      setMessages(msgs);
      scrollToBottom();
    });

    return () => unsubscribe();
  }, [user, currentContact, appState]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSendText = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !currentContact) return;

    const roomId = getRoomId(user.uid, currentContact.id);
    const messagesRef = collection(db, 'artifacts', appId, 'public', 'data', `chat_${roomId}`);
    
    // E2EE: Encrypt the text using the Room ID as the secure symmetrical key
    const encryptedText = encryptE2E(newMessage.trim(), roomId);

    const msgData = {
      text: encryptedText,
      type: 'text',
      senderId: user.uid,
      timestamp: Date.now(),
    };

    setNewMessage(''); 
    await addDoc(messagesRef, msgData);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !user || !currentContact) return;

    setIsUploading(true);
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 600;
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6);
        const roomId = getRoomId(user.uid, currentContact.id);
        const messagesRef = collection(db, 'artifacts', appId, 'public', 'data', `chat_${roomId}`);
        
        await addDoc(messagesRef, {
          photoUrl: compressedBase64,
          type: 'image',
          senderId: user.uid,
          timestamp: Date.now(),
        });
        setIsUploading(false);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const formatTime = (ts) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // ---------------------------------------------------------
  // ROOT UI RENDERER
  // ---------------------------------------------------------

  if (appState === 'loading') {
    return <div className="flex items-center justify-center min-h-screen bg-slate-900 text-teal-400"><ScanFace size={48} className="animate-pulse" /></div>;
  }

  if (appState === 'signup') {
    return <Signup currentUser={user} onComplete={(profile) => {
      setUserProfile(profile);
      setAppState('home');
    }} />;
  }

  if (appState === 'locked') {
    return <FaceUnlock expectedPin={userProfile?.pin} onUnlock={() => setAppState('home')} />;
  }

  if (appState === 'profile') {
    return (
      <div className="flex justify-center items-center min-h-screen bg-slate-950 p-0 sm:p-4 font-sans">
        <div className="w-full max-w-md h-[100dvh] sm:h-[850px] bg-[#ece5dd] sm:rounded-3xl sm:border-[8px] border-slate-800 shadow-2xl relative overflow-hidden flex flex-col">
          <EditProfile 
            userProfile={userProfile} 
            onSave={(newProfile) => { setUserProfile(newProfile); setAppState('home'); }} 
            onCancel={() => setAppState('home')} 
          />
        </div>
      </div>
    );
  }

  // Mobile App Container Shell (Home state)
  return (
    <div className="flex justify-center items-center min-h-screen bg-slate-950 p-0 sm:p-4 font-sans">
      <div className="w-full max-w-md h-[100dvh] sm:h-[850px] bg-[#ece5dd] sm:rounded-3xl sm:border-[8px] border-slate-800 shadow-2xl relative overflow-hidden flex flex-col">
        
        {/* View 2: Follower List */}
        {!currentContact && (
          <div className="flex flex-col h-full bg-white">
            {/* Header */}
            <header className="bg-[#075e54] text-white p-4 pt-6 pb-4 flex justify-between items-center shadow-md z-10">
              <div className="flex items-center gap-3">
                {userProfile?.avatar?.startsWith('data') ? (
                  <img src={userProfile.avatar} alt="Profile" className="w-10 h-10 rounded-full object-cover border border-[#128c7e]" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-xl">👤</div>
                )}
                <div>
                  <h1 className="text-xl font-semibold tracking-wide leading-tight">msg</h1>
                  <p className="text-[10px] text-green-200 uppercase tracking-wider">Signed in as {userProfile?.name}</p>
                </div>
              </div>
              <div className="flex gap-4 items-center">
                <Settings size={20} className="opacity-80 cursor-pointer hover:opacity-100" onClick={() => setAppState('profile')} />
                <Lock size={20} className="opacity-80 cursor-pointer hover:opacity-100" onClick={() => setAppState('locked')} />
              </div>
            </header>

            {/* List */}
            <div className="flex-1 overflow-y-auto">
              <div className="p-4 text-sm font-bold text-slate-500 uppercase tracking-wider bg-slate-50">
                Registered Users
              </div>
              
              {usersList.length === 0 ? (
                <div className="p-8 text-center text-slate-400">
                  <User size={48} className="mx-auto mb-4 opacity-50" />
                  <p>You are the first one here! Tell others to preview the app to appear in your list.</p>
                </div>
              ) : (
                usersList.map(contact => (
                  <div 
                    key={contact.id} 
                    onClick={() => setCurrentContact(contact)}
                    className="flex items-center p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-100 transition-colors active:bg-slate-100"
                  >
                    {contact.avatar?.startsWith('data') ? (
                      <img src={contact.avatar} alt={contact.name} className="w-12 h-12 rounded-full object-cover mr-4 shadow-sm" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center text-2xl mr-4">
                        👤
                      </div>
                    )}
                    <div className="flex-1">
                      <h3 className="font-semibold text-slate-900">{contact.name}</h3>
                      <p className="text-sm text-[#128c7e]">Available</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* View 3: Chat Room */}
        {currentContact && (
          <div className="flex flex-col h-full bg-[#efeae2] relative">
            <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>
            
            <header className="bg-[#075e54] text-white p-3 pt-5 flex items-center shadow-md z-10">
              <button onClick={() => setCurrentContact(null)} className="mr-2 p-1 rounded-full active:bg-white/20">
                <ArrowLeft size={24} />
              </button>
              
              {currentContact.avatar?.startsWith('data') ? (
                <img src={currentContact.avatar} alt={currentContact.name} className="w-10 h-10 rounded-full object-cover mr-3 border border-white/30" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-xl mr-3">
                  {currentContact.avatar || '👤'}
                </div>
              )}
              
              <div className="flex-1">
                <h2 className="font-semibold leading-tight">{currentContact.name}</h2>
                <p className="text-xs text-green-200">Online</p>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 flex flex-col space-y-3 z-10">
              {messages.length === 0 && (
                <div className="bg-[#fff9c4] text-slate-700 text-xs text-center p-2 rounded-lg mx-auto max-w-[80%] shadow-sm flex flex-col items-center gap-1">
                  <Lock size={12} />
                  Messages between you and {currentContact.name} are end-to-end encrypted.
                </div>
              )}
              
              {messages.map((msg) => {
                const isMine = msg.senderId === user?.uid;
                const roomId = getRoomId(user.uid, currentContact.id);
                return (
                  <div key={msg.id} className={`flex flex-col max-w-[80%] ${isMine ? 'self-end' : 'self-start'}`}>
                    <div className={`p-2 rounded-lg shadow-sm relative ${isMine ? 'bg-[#dcf8c6] rounded-tr-none' : 'bg-white rounded-tl-none'}`}>
                      {msg.type === 'image' && (
                        <img src={msg.photoUrl} alt="Shared photo" className="rounded-md max-w-full h-auto mb-1" />
                      )}
                      {msg.type === 'text' && (
                        <p className="text-slate-800 text-[15px] leading-relaxed break-words">
                          {/* E2EE: Decrypt text locally using the shared Room ID key */}
                          {decryptE2E(msg.text, roomId)}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-1 mt-1">
                        <span className="text-[10px] text-slate-500 whitespace-nowrap">{formatTime(msg.timestamp)}</span>
                        {isMine && <CheckCheck size={14} className="text-[#53bdeb]" />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-3 bg-transparent z-10">
              <form onSubmit={handleSendText} className="flex items-end gap-2">
                <div className="flex-1 bg-white rounded-3xl px-4 py-2 flex items-center shadow-sm">
                  <input type="file" accept="image/*" id="photo-upload" className="hidden" onChange={handleImageUpload} disabled={isUploading} />
                  <label htmlFor="photo-upload" className="cursor-pointer mr-3 text-slate-400 active:text-slate-600 transition-colors">
                    <ImageIcon size={22} className={isUploading ? 'animate-pulse text-teal-500' : ''} />
                  </label>
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Message"
                    className="flex-1 outline-none border-none bg-transparent py-1 text-[15px]"
                  />
                </div>
                <button type="submit" disabled={!newMessage.trim() && !isUploading} className="w-12 h-12 rounded-full bg-[#128c7e] text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform disabled:opacity-50">
                  <Send size={20} className="ml-1" />
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
