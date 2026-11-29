import { RequireRole } from '@/components/RequireRole';
import { DressUpGame } from '@/components/dandan/DressUpGame';

export default function DressUpPage() {
  return (
    <RequireRole roles={['USER']}>
      <DressUpGame />
    </RequireRole>
  );
}
