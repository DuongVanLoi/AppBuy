import React from 'react';

import { LegalView } from '../components/LegalView';
import { terms } from '../data/legal';
import { useStore } from '../store/AppStore';

export default function TermsScreen() {
  const { state } = useStore();
  return <LegalView doc={terms(state.settings)} />;
}
