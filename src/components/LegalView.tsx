import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { LEGAL_DRAFT, type LegalDoc } from '../data/legal';
import { colors, fonts, themed } from '../theme';

export function LegalView({ doc }: { doc: LegalDoc }) {
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 8 }}>
      <Text style={styles.title}>{doc.title}</Text>
      {LEGAL_DRAFT ? <Text style={styles.draft}>Bản nháp, chờ VHFresh duyệt nội dung pháp lý.</Text> : null}
      {doc.sections.map(([head, body]) => (
        <React.Fragment key={head}>
          <Text style={styles.head}>{head}</Text>
          <Text style={styles.body}>{body}</Text>
        </React.Fragment>
      ))}
    </ScrollView>
  );
}

const styles = themed(() =>
  StyleSheet.create({
  title: { fontFamily: fonts.serif, fontSize: 22, color: colors.green800 },
  draft: { fontFamily: fonts.medium, fontSize: 12, color: colors.honey },
  head: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink, marginTop: 10 },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink2, lineHeight: 21 },
}),
);
