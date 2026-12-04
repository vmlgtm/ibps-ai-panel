'use client';

import { useEffect } from 'react';
import { authClient } from '@/lib/auth/client';
import { consumeGoogleSignInEvent } from '@/lib/analytics';

export function AuthAnalytics() {
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (isPending) return;
    const user = session?.user;
    if (!user?.id) return;
    consumeGoogleSignInEvent(user);
  }, [isPending, session]);

  return null;
}
