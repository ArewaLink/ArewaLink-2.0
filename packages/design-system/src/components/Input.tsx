import React, { InputHTMLAttributes, TextareaHTMLAttributes, useState, ReactNode } from 'react';
import { Eye, EyeOff, Search, X, AlertCircle } from 'lucide-react';

export interface BaseInputProps {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

export type TextInputProps = InputHTMLAttributes<HTMLInputElement> &
  BaseInputProps & {
    multiline?: false;
    isPassword?: boolean;
    isSearch?: boolean;
    onClear?: () => void;
  };

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> &
  BaseInputProps & {
    multiline: true;
    rows?: number;
  };

export type InputProps = TextInputProps | TextareaProps;

export const Input = React.forwardRef<HTMLInputElement | HTMLTextAreaElement, InputProps>(
  (props, ref) => {
    const [showPassword, setShowPassword] = useState(false);

    const baseInputStyles =
      'w-full bg-[#161E1A] dark:bg-[#161E1A] text-[#F0F4F2] placeholder-[#677E73] text-sm rounded-lg border transition-all duration-150 outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';

    if (props.multiline === true) {
      const {
        label,
        hint,
        error,
        leftIcon,
        rightIcon,
        fullWidth = true,
        disabled,
        className = '',
        id,
        rows = 3,
        multiline,
        ...textareaProps
      } = props;

      const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
      const hintId = hint && inputId ? `${inputId}-hint` : undefined;
      const errorId = error && inputId ? `${inputId}-error` : undefined;
      const stateStyles = error
        ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]/20'
        : 'border-[#24322B] focus:border-[#0F5A38] focus:ring-[#0F5A38]/20 hover:border-[#419E70]/50';

      return (
        <div className={`${fullWidth ? 'w-full' : ''} space-y-1.5`}>
          {label && (
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-[#D2E8DD] select-none"
            >
              {label}
            </label>
          )}
          <textarea
            id={inputId}
            ref={ref as React.Ref<HTMLTextAreaElement>}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId || hintId}
            rows={rows}
            className={`${baseInputStyles} ${stateStyles} p-3 ${className}`}
            {...textareaProps}
          />
          {error ? (
            <p id={errorId} role="alert" className="flex items-center gap-1 text-xs text-[#EF4444]">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          ) : hint ? (
            <p id={hintId} className="text-xs text-[#677E73]">{hint}</p>
          ) : null}
        </div>
      );
    }

    const {
      label,
      hint,
      error,
      leftIcon,
      rightIcon,
      fullWidth = true,
      disabled,
      className = '',
      id,
      isPassword = false,
      isSearch = false,
      onClear,
      value,
      type = isPassword ? (showPassword ? 'text' : 'password') : 'text',
      multiline,
      ...inputProps
    } = props;

    const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
    const hintId = hint && inputId ? `${inputId}-hint` : undefined;
    const errorId = error && inputId ? `${inputId}-error` : undefined;
    const hasValue = value !== undefined && value !== '' && value !== null;
    const stateStyles = error
      ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]/20'
      : 'border-[#24322B] focus:border-[#0F5A38] focus:ring-[#0F5A38]/20 hover:border-[#419E70]/50';

    return (
      <div className={`${fullWidth ? 'w-full' : ''} space-y-1.5`}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-[#D2E8DD] select-none"
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {isSearch && !leftIcon ? (
            <div className="absolute left-3 pointer-events-none text-[#677E73]">
              <Search className="w-4 h-4" />
            </div>
          ) : leftIcon ? (
            <div className="absolute left-3 pointer-events-none text-[#677E73]">
              {leftIcon}
            </div>
          ) : null}

          <input
            id={inputId}
            ref={ref as React.Ref<HTMLInputElement>}
            type={type}
            value={value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId || hintId}
            className={`${baseInputStyles} ${stateStyles} h-10 px-3.5 ${
              isSearch || leftIcon ? 'pl-9' : ''
            } ${isPassword || (isSearch && hasValue) || rightIcon ? 'pr-10' : ''} ${className}`}
            {...inputProps}
          />

          {/* Password Visibility Toggle */}
          {isPassword && !disabled && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 p-1 text-[#677E73] hover:text-[#D2E8DD] transition-colors"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}

          {/* Search Clear Button */}
          {isSearch && hasValue && !disabled && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="absolute right-3 p-1 text-[#677E73] hover:text-[#D2E8DD] transition-colors"
              aria-label="Clear search query"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Custom Right Icon */}
          {rightIcon && !isPassword && (!isSearch || !hasValue) && (
            <div className="absolute right-3 pointer-events-none text-[#677E73]">
              {rightIcon}
            </div>
          )}
        </div>

        {/* Validation Error Message or Helper Hint */}
        {error ? (
          <p id={errorId} role="alert" className="flex items-center gap-1 text-xs text-[#EF4444]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-[#677E73]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
