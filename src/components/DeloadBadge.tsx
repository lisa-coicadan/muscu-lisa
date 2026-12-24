/** « Deload » en jaune, à côté du nom d'une séance allégée. */
const DeloadBadge = ({ className = '' }: { className?: string }) => (
  <span className={`inline-block shrink-0 whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 align-middle text-xs font-semibold leading-4 tracking-normal text-warning ${className}`}>Deload</span>
);

export default DeloadBadge;
