import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MARQUEURS_SIGNALISATION } from '../map/pictos';
import type { AnnonceIncident } from '../navigation/useIncidentsTrajet';
import { ANNULABLE_MS, formatDuration } from '../shared';

/* Couleurs de la maquette, FIGEES : le bandeau porte son propre fond, de jour comme de nuit. */
const VERT = '#0F5C2E';
const BLEU = '#1E5FB8';
const OR = '#F0B429';

/**
 * << LA NOTIFICATION EXPLIQUE LA CAUSE >> — document de decembre 2026, paragraphe 2.4. Vert pour un
 * bouchon ou un accident, avec « Annuler » ; bleu pour une inondation, avec « OK » seulement.
 *
 * LE NOUVEAU TRAJET EST DEJA APPLIQUE quand il s'affiche : ne rien toucher, c'est l'accepter. Un
 * conducteur n'a pas a repondre pour etre bien guide.
 */
export function BandeauIncident({
  annonce,
  haut,
  onAnnuler,
  onFermer,
}: {
  annonce: AnnonceIncident;
  haut: number;
  onAnnuler: () => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [reste, setReste] = useState(ANNULABLE_MS / 1000);
  useEffect(() => {
    const debut = Date.now();
    setReste(ANNULABLE_MS / 1000);
    const m = setInterval(() => {
      const s = Math.ceil((ANNULABLE_MS - (Date.now() - debut)) / 1000);
      if (s <= 0) onFermer();
      else setReste(s);
    }, 250);
    return () => clearInterval(m);
  }, [annonce, onFermer]);

  const kind = annonce.type === 'barree' ? 'block' : annonce.type === 'prudence' ? 'flood' : annonce.raison;
  const eau = kind === 'flood';
  const minutes = (s: number) => formatDuration(Math.max(60, Math.abs(s)));
  return (
    <View style={[styles.cadre, { top: haut, backgroundColor: eau ? BLEU : VERT }]} accessibilityRole="alert">
      <View style={styles.tete}>
        <Image source={MARQUEURS_SIGNALISATION[kind]} style={styles.image} />
        <View style={styles.flex}>
          <Text style={styles.sur}>{t(eau ? 'incident.securite' : 'incident.nouveauTrajet')}</Text>
          <Text style={styles.titre}>
            {annonce.type === 'prudence'
              ? t('incident.prudence')
              : annonce.type === 'barree'
                ? t('incident.barree')
                : t(`incident.evite_${annonce.raison}`, { duree: minutes(annonce.gainS) })}
          </Text>
          {annonce.type === 'detour' && eau && annonce.ecartS >= 60 ? (
            <Text style={styles.detail}>{t('incident.tempsEnPlus', { duree: minutes(annonce.ecartS) })}</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.pied}>
        {annonce.type === 'detour' && annonce.annulable ? (
          <>
            <Pressable onPress={onAnnuler} accessibilityRole="button" style={styles.bouton}>
              <Text style={[styles.boutonTexte, { color: VERT }]} numberOfLines={1} adjustsFontSizeToFit>
                {t('incident.annuler')}
              </Text>
            </Pressable>
            <Text style={styles.detail}>{t('incident.fermeDans', { s: reste })}</Text>
          </>
        ) : (
          <Pressable onPress={onFermer} accessibilityRole="button" style={styles.bouton}>
            <Text style={[styles.boutonTexte, { color: eau ? BLEU : VERT }]}>OK</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: {
    position: 'absolute',
    left: 14,
    right: 14,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    zIndex: 21,
    elevation: 21,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tete: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  image: { width: 34, height: 34 },
  sur: { color: OR, fontSize: 11, fontWeight: '800' as const, letterSpacing: 0.5, textTransform: 'uppercase' },
  titre: { color: '#FFFFFF', fontSize: 17, lineHeight: 22, fontWeight: '800' as const },
  detail: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5 },
  /* Le decompte SOUS le bouton, comme sur la maquette : a cote, il se repliait sur un ecran etroit. */
  pied: { alignItems: 'flex-start', gap: 6 },
  /* Quarante-quatre points de haut : on l'atteint en roulant, sans viser. */
  bouton: { backgroundColor: '#FFFFFF', borderRadius: 22, height: 44, paddingHorizontal: 18, justifyContent: 'center' },
  boutonTexte: { fontSize: 14.5, fontWeight: '800' as const },
});
