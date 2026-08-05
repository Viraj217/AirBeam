import * as React from 'react';
import { cn } from '@/lib/utils';

const Button = React.forwardRef(
  ({ className, variant = 'primary', size = 'default', disabled, ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center font-bold rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:pointer-events-none disabled:opacity-40 select-none cursor-pointer';

    const variants = {
      primary:
        'bg-gradient-to-r from-sky-400 to-indigo-500 text-slate-950 shadow-lg shadow-sky-500/20 hover:opacity-95 hover:-translate-y-0.5 hover:shadow-sky-500/40 active:translate-y-0',
      secondary:
        'bg-slate-800 text-slate-100 border border-white/10 hover:bg-slate-700 hover:border-white/20',
      outline:
        'border border-white/10 bg-transparent hover:bg-white/5 text-slate-200',
      ghost:
        'bg-transparent hover:bg-white/10 text-slate-300 hover:text-white',
      danger:
        'bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/25 hover:border-rose-500/40',
      success:
        'bg-gradient-to-r from-emerald-500 to-sky-400 text-slate-950 shadow-lg shadow-emerald-500/20 hover:opacity-95',
    };

    const sizes = {
      default: 'h-11 px-5 py-2 text-sm',
      sm: 'h-9 px-3 text-xs',
      lg: 'h-12 px-6 text-base',
      icon: 'h-9 w-9 p-0',
    };

    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
