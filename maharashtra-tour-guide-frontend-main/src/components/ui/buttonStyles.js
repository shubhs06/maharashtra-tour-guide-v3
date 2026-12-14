const base =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60'
const variants = {
  primary: 'bg-saffron-500 text-teal-950 hover:bg-saffron-400',
  secondary: 'bg-teal-800 text-white hover:bg-teal-700',
  outline: 'border border-teal-800 text-teal-800 hover:bg-teal-50',
  ghost: 'text-teal-800 hover:bg-teal-50',
  danger: 'bg-red-700 text-white hover:bg-red-600',
}
const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2.5 text-sm', lg: 'px-6 py-3 text-base' }

export const buttonClasses = ({ variant = 'primary', size = 'md', className = '' } = {}) =>
  `${base} ${variants[variant]} ${sizes[size]} ${className}`
