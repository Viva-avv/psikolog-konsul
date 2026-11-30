'use client';

import type { ReactNode } from 'react';
import { RequireRole } from '@/components/RequireRole';
import { IdleLock } from '@/components/IdleLock';
import { PsychologistNav } from '@/components/PsychologistNav';

/** Every portal page: psychologists only, locked after inactivity. Sign-in lives outside this group (/psychologist/login). */
export default function PsychologistPortalLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole roles={['PSYCHOLOGIST']}>
      <IdleLock />
      <PsychologistNav />
      {children}
    </RequireRole>
  );
}
