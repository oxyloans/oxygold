import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8656d9] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55',
  {
    variants: {
      variant: {
        default: 'bg-[#6339b4] text-white shadow-xs hover:bg-[#522c9c]',
        destructive:
          'border border-[#f3c4c4] bg-[#fff5f5] text-[#b42318] shadow-xs hover:bg-[#fde8e8]',
        outline:
          'border border-[#d4cbe6] bg-white text-[#2f204a] shadow-2xs hover:bg-[#f4effc] hover:border-[#cbb8ef]',
        secondary:
          'bg-[#efe9fa] text-[#532c9b] hover:bg-[#e4ddef]',
        ghost: 'text-[#3a2b56] hover:bg-[#f3eefb] hover:text-[#231b37]',
        link: 'text-[#6339b4] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-10 rounded-xl px-6',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { Button, buttonVariants };
