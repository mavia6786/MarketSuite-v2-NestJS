// Small red message under a form field.
export default function FieldError({ msg, className = '' }) {
  if (!msg) return null;
  return <p role="alert" className={`mt-1 text-xs font-semibold text-red-500 ${className}`}>{msg}</p>;
}
