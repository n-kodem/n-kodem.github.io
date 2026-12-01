import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from './Icons';

interface CopyButtonProps {
  value: string;
  label: string;
  ariaLabel: string;
  successText: string;
  failureText: string;
  compact?: boolean;
}

let lastAnnouncement = '';

export function CopyButton({
  value,
  label,
  ariaLabel,
  successText,
  failureText,
  compact = false,
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [tipText, setTipText] = useState('');
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    setStatus('idle');
    setTipText('');

    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      ok = false;
    }

    let message = ok ? successText : failureText;
    // Append NBSP when repeating the exact same message so VoiceOver re-announces it.
    if (message === lastAnnouncement) {
      message += '\u00A0';
    }
    lastAnnouncement = message;

    // Restart feedback cleanly without disabling the button.
    void btnRef.current?.offsetWidth;
    setStatus(ok ? 'copied' : 'failed');
    requestAnimationFrame(() => setTipText(message));

    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setTipText('');
      timerRef.current = null;
    }, 2000);
  };

  return (
    <span className="copy-wrap">
      <button
        ref={btnRef}
        type="button"
        className={compact ? 'copy-btn btn-compact' : 'copy-btn'}
        aria-label={ariaLabel}
        data-copied={status === 'copied' ? '' : undefined}
        data-failed={status === 'failed' ? '' : undefined}
        onClick={handleCopy}
      >
        {status === 'copied' ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
        <span>{label}</span>
      </button>
      <span className="copy-tip" role="status">
        {tipText}
      </span>
    </span>
  );
}
