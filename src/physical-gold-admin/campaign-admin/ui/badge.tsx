import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-[#d7c7f5] bg-[#efe9fa] text-[#532c9b]',
        secondary: 'border-[#e4ddef] bg-[#f3f0f8] text-[#5b4c76]',
        destructive: 'border-[#f3c4c4] bg-[#fdecec] text-[#b42318]',
        success: 'border-[#c1dfd3] bg-[#e6f6ec] text-[#166534]',
        warning: 'border-[#fde68a] bg-[#fef3c7] text-[#92400e]',
        outline: 'border-[#e4ddef] text-[#3a2b56]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
