import React from 'react';

import { LegalView } from '../components/LegalView';
import { privacy } from '../data/legal';

export default function PrivacyScreen() {
  return <LegalView doc={privacy()} />;
}
