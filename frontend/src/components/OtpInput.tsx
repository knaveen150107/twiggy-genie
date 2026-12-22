import { useRef } from 'react';

export type OtpStatus = 'idle' | 'success' | 'error';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  status: OtpStatus;
  disabled?: boolean;
}

const LENGTH = 6;

export function OtpInput({ value, onChange, status, disabled }: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i] ?? '');

  const focusAt = (index: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, index));
    refs.current[clamped]?.focus();
  };

  const setDigit = (index: number, char: string) => {
    const next = [...digits];
    next[index] = char;
    onChange(next.join(''));
  };

  const handleChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setDigit(index, '');
      return;
    }

    if (cleaned.length > 1) {
      // Handle autofill / multi-char input
      const next = [...digits];
      for (let j = 0; j < cleaned.length && index + j < LENGTH; j++) {
        next[index + j] = cleaned.charAt(j);
      }
      onChange(next.join(''));
      focusAt(Math.min(index + cleaned.length, LENGTH - 1));
      return;
    }

    setDigit(index, cleaned);
    if (index < LENGTH - 1) focusAt(index + 1);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        setDigit(index, '');
      } else if (index > 0) {
        e.preventDefault();
        setDigit(index - 1, '');
        focusAt(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusAt(index - 1);
    } else if (e.key === 'ArrowRight' && index < LENGTH - 1) {
      e.preventDefault();
      focusAt(index + 1);
    }
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').trim();
    if (!pasted) return;
    const next = [...digits];
    for (let j = 0; j < pasted.length && index + j < LENGTH; j++) {
      next[index + j] = pasted.charAt(j);
    }
    onChange(next.join(''));
    focusAt(Math.min(index + pasted.length, LENGTH) - 1);
  };

  const statusClasses =
    status === 'success'
      ? 'otp-box-success'
      : status === 'error'
        ? 'otp-box-error'
        : '';

  return (
    <div
      className={`otp-container ${status === 'error' ? 'animate-otp-shake' : ''}`}
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          autoFocus={i === 0}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          className={`otp-box ${statusClasses}`}
        />
      ))}
    </div>
  );
}
