interface SpinnerProps {
  size?: 'sm' | 'md';
}

export default function Spinner({ size = 'md' }: SpinnerProps) {
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-8 w-8';
  return <div className={`${dim} animate-spin rounded-full border-2 border-gray-300 border-t-green-600`} />;
}
