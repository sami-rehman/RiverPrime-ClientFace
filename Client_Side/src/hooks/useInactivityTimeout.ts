import { useState, useEffect, useCallback, useRef } from 'react';
import { DEFAULT_TIMEOUT, DEFAULT_WARNING_TIME } from '../common/constants';

export interface InactivityConfig {
  timeout: number;
  warningTime: number;
  onTimeout: () => void;
  onWarning?: () => void;
  onActivity?: () => void;
}

export interface InactivityState {
  showWarning: boolean;
  secondsRemaining: number;
  resetTimer: () => void;
  logout: () => void;
}



export const useInactivityTimeout = (config: Partial<InactivityConfig> = {}): InactivityState => {
  const {
    timeout = DEFAULT_TIMEOUT,
    warningTime = DEFAULT_WARNING_TIME,
    onTimeout,
    onWarning,
    onActivity,
  } = config;

  const [showWarning, setShowWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const warningTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const showWarningRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (warningTimeoutRef.current) {
      clearTimeout(warningTimeoutRef.current);
      warningTimeoutRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const timeoutValueRef = useRef(timeout);
  const warningTimeValueRef = useRef(warningTime);
  const onTimeoutRef = useRef(onTimeout);
  const onWarningRef = useRef(onWarning);
  const onActivityRef = useRef(onActivity);

  useEffect(() => {
    timeoutValueRef.current = timeout;
    warningTimeValueRef.current = warningTime;
    onTimeoutRef.current = onTimeout;
    onWarningRef.current = onWarning;
    onActivityRef.current = onActivity;
  }, [timeout, warningTime, onTimeout, onWarning, onActivity]);

  const handleTimeout = useCallback(() => {
    // console.log('⏱️ Session expired due to inactivity');
    clearTimers();
    setShowWarning(false);
    showWarningRef.current = false;
    if (onTimeoutRef.current) {
      onTimeoutRef.current();
    }
  }, [clearTimers]);

  const startCountdown = useCallback(() => {
    const warningSeconds = Math.floor(warningTimeValueRef.current / 1000);
    setSecondsRemaining(warningSeconds);

    countdownIntervalRef.current = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const showWarningModal = useCallback(() => {
    // console.log('⚠️ Inactivity warning - session will expire soon');
    setShowWarning(true);
    showWarningRef.current = true;
    startCountdown();
    
    if (onWarningRef.current) {
      onWarningRef.current();
    }
  }, [startCountdown]);

  const resetTimer = useCallback(() => {
    const now = Date.now();
    const wasWarningShown = showWarningRef.current;
    
    lastActivityRef.current = now;

    clearTimers();

    if (wasWarningShown) {
      // console.log('✅ Activity detected - session extended');
      setShowWarning(false);
      showWarningRef.current = false;
      
      if (onActivityRef.current) {
        onActivityRef.current();
      }
    }

    const timeoutValue = timeoutValueRef.current;
    const warningTimeValue = warningTimeValueRef.current;
    const warningDelay = timeoutValue - warningTimeValue;
    // console.log(`⏰ Inactivity timer started: warning in ${warningDelay/1000}s, logout in ${timeoutValue/1000}s`);
    
    warningTimeoutRef.current = setTimeout(() => {
      showWarningModal();
    }, warningDelay);

    timeoutRef.current = setTimeout(() => {
      handleTimeout();
    }, timeoutValue);
  }, [clearTimers, showWarningModal, handleTimeout]);

  const handleActivity = useCallback(() => {
    const now = Date.now();
    const timeSinceLastActivity = now - lastActivityRef.current;
    
    if (timeSinceLastActivity >= 1000) {
      // console.log('🔄 Activity detected - extending session');
      resetTimer();
    }
  }, [resetTimer]);

  const logout = useCallback(() => {
    // console.log('🔐 Manual logout triggered');
    handleTimeout();
  }, [handleTimeout]);

  useEffect(() => {
    const events = [
        'mousewheel',
        'scroll',
        'mousemove',
        'mousedown',
        'keydown',
        'touchstart',
        'click',
    ];

    events.forEach((event) => {
      document.addEventListener(event, handleActivity, { passive: true });
    });

    resetTimer();

    return () => {
      events.forEach((event) => {
        document.removeEventListener(event, handleActivity);
      });
      clearTimers();
    };
  }, []);

  return {
    showWarning,
    secondsRemaining,
    resetTimer,
    logout,
  };
};

