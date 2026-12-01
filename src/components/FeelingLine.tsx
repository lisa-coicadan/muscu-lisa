import { describeFeeling, FeelingRecord, isWeakSession } from '@/lib/feeling';

// La forme d'une séance passée, en une ligne à lire à côté de ses perfs. En ambre quand
// elle était faible ; rien quand elle n'a pas été notée.
const FeelingLine = ({ record, className = '' }: { record: FeelingRecord & { difficulty?: number }; className?: string }) => {
  const text = describeFeeling(record);
  if (!text) return null;
  return <p className={`text-xs ${isWeakSession(record) ? 'text-warning' : 'text-muted-foreground'} ${className}`}>{text}</p>;
};

export default FeelingLine;
