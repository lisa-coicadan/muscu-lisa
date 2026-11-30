import { Pause, Play } from 'lucide-react';

const layer = 'absolute inset-0 transition-[opacity,filter] duration-150';
const shown = 'opacity-100 blur-0';
const hidden = 'opacity-0 blur-[6px]';

// Icône Lecture / Pause des deux minuteurs : les deux sont superposées et passent de l'une à
// l'autre en fondu flouté, l'icône semble se transformer.
const SwapIcon = ({ running, size = 14 }: { running: boolean; size?: number }) => (
  <span className="relative inline-block shrink-0" style={{ width: size, height: size }} aria-hidden="true">
    <Play size={size} data-icon="play" className={`${layer} ${running ? hidden : shown}`} />
    <Pause size={size} data-icon="pause" className={`${layer} ${running ? shown : hidden}`} />
  </span>
);

export default SwapIcon;
