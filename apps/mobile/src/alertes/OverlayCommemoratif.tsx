import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { photoEvenement } from './photosEvenements';
import {
  DUREE_OVERLAY_MS,
  enteteDepuisTitre,
  progression,
  secondesRestantes,
} from './overlayCommemoratifRegles';
import { anniversaire, evenementParId, ordinal, type Alerte } from '../shared/alertes';
import type { Language } from '../shared';

/**
 * ================================================================================
 * LA FENETRE DES JOURNEES DE MEMOIRE — synthese du client du 8 decembre, section B
 * ================================================================================
 *
 * LE DOCUMENT EST ECRIT EN KOTLIN POUR UNE APPLICATION ANDROID NATIVE : un `Dialog`, un
 * `FrameLayout`, un `CountDownTimer`. WIN n'est pas ecrite comme cela. Ce qui a ete repris,
 * c'est la DEMANDE — voile sombre, carte blanche centree, en-tete vert degrade, photo dedans,
 * barre d'or, bouton de sortie, dix secondes — et non les classes, qui n'existent pas ici. Les
 * valeurs chiffrees de sa page 6 sont gardees telles quelles : rayon 20, marge 24, photo 180,
 * voile a 60 %, texte #333333, or #F0B429, verts #1B5E20 et #2E7D32.
 *
 * ================================================================================
 * LE MODAL RESTE MONTE, ET C'EST UNE QUESTION DE SURVIE POUR L'APPLICATION
 * ================================================================================
 *
 * L'arracher de l'arbre pendant qu'il est affiche fige Android : la fenetre native reste a
 * l'ecran, vide, au-dessus de tout, et plus rien ne repond — l'utilisateur le decrit comme
 * << l'application se bloque et se ferme >>. C'est arrive deux fois, le 24 octobre sur l'ajout
 * d'un lieu et le 19 novembre sur une feuille imbriquee. La regle qui en est sortie est tenue
 * ici : `visible` commande, le composant ne rend JAMAIS `null` tant qu'il est affiche, et
 * l'alerte est memorisee pour que le contenu reste dessinable pendant que la fenetre s'efface.
 *
 * ================================================================================
 * AUCUN MOT NOUVEAU N'A ETE INVENTE
 * ================================================================================
 *
 * Le titre et le texte viennent des traductions qui existent depuis des semaines dans les cinq
 * langues. Le bouton reutilise `alertes.fermer`, dont les cinq valeurs sont celles, attestees,
 * de `qibla.close`. Le document demande le mot << Continuer >> : ecrire ce mot-la aurait
 * demande d'inventer du kabyle et du derija, ce que la meme synthese interdit formellement pour
 * la voix. Le compte a rebours, lui, est un NOMBRE suivi de << s >> : il se lit dans les cinq
 * langues sans qu'on ait rien a traduire.
 */

/** 10 s en entier, puis 0 : un rendu par seconde, pas un par image. */
const PAS_MS = 250;

type Props = {
  /** L'alerte a montrer, ou `null` : la fenetre se ferme. */
  alerte: Alerte | null;
  lang: Language;
  onFermer: () => void;
};

export function OverlayCommemoratif({ alerte, lang, onFermer }: Props) {
  const { t } = useTranslation();
  const visible = alerte != null;

  /* LA DERNIERE ALERTE NON NULLE, gardee pour la duree de l'effacement. Sans elle, le contenu
   * disparaitrait d'un coup pendant que la fenetre, elle, s'efface en fondu — on verrait une
   * carte blanche vide reculer. */
  const derniere = useRef<Alerte | null>(null);
  if (alerte) derniere.current = alerte;
  const montree = alerte ?? derniere.current;

  /* LA SORTIE EST LUE DANS UNE REF, et l'effet n'en depend pas. L'appelant d'aujourd'hui la
   * memorise correctement ; celui de demain l'oubliera, et l'effet repartirait a chaque rendu
   * du parent - minuteur relance, barre d'or revenue a plein, fenetre qui ne se ferme jamais.
   * Le composant ne doit pas dependre de la discipline de qui l'appelle. */
  const sortir = useRef(onFermer);
  sortir.current = onFermer;

  const [ecoule, setEcoule] = useState(0);
  const largeur = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible) return;
    setEcoule(0);
    largeur.setValue(1);
    /* LA BARRE TOURNE SUR LE FIL NATIF — `scaleX` et non `width`, parce qu'une largeur anime
     * la mise en page a chaque image et fait travailler le fil JavaScript pendant dix
     * secondes, au moment precis ou l'application vient de demarrer. */
    const anim = Animated.timing(largeur, {
      toValue: 0,
      duration: DUREE_OVERLAY_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    anim.start();
    const debut = Date.now();
    const horloge = setInterval(() => setEcoule(Date.now() - debut), PAS_MS);
    const fin = setTimeout(() => sortir.current(), DUREE_OVERLAY_MS);
    return () => {
      anim.stop();
      clearInterval(horloge);
      clearTimeout(fin);
    };
  }, [visible, largeur]);

  const evenement = montree?.id ? evenementParId(montree.id) : null;
  const photo = montree?.id ? photoEvenement(montree.id) : null;
  const titreComplet = evenement ? t(`alertes.event.${evenement.id}.title`) : '';
  const { date, nom } = enteteDepuisTitre(titreComplet);
  const n = evenement ? anniversaire(evenement) : null;
  const corps = evenement
    ? t(`alertes.event.${evenement.id}.body`, { n: n != null ? ordinal(n, lang) : '' })
    : '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onFermer}>
      {/* Le voile est un FRERE de la carte, jamais son parent : un Pressable parent volerait le
          toucher a ce qu'il contient — defaut du 19 novembre sur la fenetre de la Qibla. */}
      <Pressable style={styles.voile} onPress={onFermer} accessibilityRole="button" />

      <View style={styles.centre} pointerEvents="box-none">
        <View style={styles.carte}>
          <LinearGradient
            colors={['#1B5E20', '#2E7D32']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.entete}
          >
            <Text style={styles.drapeau}>{evenement?.icone ?? '🇩🇿'}</Text>
            <View style={styles.enteteTextes}>
              <Text style={styles.date} numberOfLines={1}>
                {date}
              </Text>
              {nom ? (
                <Text style={styles.nom} numberOfLines={2}>
                  {nom}
                </Text>
              ) : null}
            </View>
            {/* Correction 10 : la croix en haut, en plus du bouton du bas. */}
            <Pressable onPress={onFermer} accessibilityRole="button" accessibilityLabel={t('alertes.fermer')} style={styles.croix}>
              <View style={styles.croixRond}>
                <Text style={styles.croixTexte}>✕</Text>
              </View>
            </Pressable>
          </LinearGradient>

          {photo ? (
            <View style={styles.cadrePhoto}>
              <Image source={photo} style={styles.photo} resizeMode="cover" accessible={false} />
              {/* LE FILTRE SEPIA QUE DEMANDE LE DOCUMENT. React Native n'a pas les filtres de
                  CSS : on pose un voile chaud tres clair par-dessus. Les trois archives sont
                  deja en noir et blanc, donc un brun a dix-huit pour cent suffit a les
                  rechauffer sans rien masquer des visages. */}
              <View style={styles.sepia} pointerEvents="none" />
            </View>
          ) : null}

          <Text style={styles.corps}>{corps}</Text>
          <View style={styles.trait} />

          <View style={styles.pied}>
            <View style={styles.colonneBarre}>
              <View style={styles.rail}>
                <Animated.View
                  style={[styles.barre, { transform: [{ scaleX: largeur }] }]}
                  pointerEvents="none"
                />
              </View>
              <Text style={styles.compte}>{secondesRestantes(ecoule)} s</Text>
            </View>
            <Pressable
              onPress={onFermer}
              accessibilityRole="button"
              style={({ pressed }) => [styles.bouton, pressed ? styles.boutonAppuye : null]}
            >
              <Text style={styles.boutonTexte}>{t('alertes.fermer')} →</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // « Voile noir semi-transparent (alpha 60 %) » — #99000000 de sa page 7.
  voile: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  /* LES VINGT-QUATRE POINTS DE MARGE SONT PORTES PAR LE FOND, PAS PAR LA CARTE - 8 decembre,
   * soir. La carte demandait `width: '100%'` ET `marginHorizontal: 24` : cent pour cent de
   * l'ecran PLUS quarante-huit points de marge font quarante-huit points de trop, et la carte
   * sortait par la droite. Mesure sur la capture : elle touchait les deux bords. Une marge
   * posee sur le fond ne peut pas s'ajouter a elle-meme. */
  centre: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  /* « Rectangle blanc centre, bords arrondis radius 20, ombre », marge 24. `overflow: 'hidden'`
   * est ce qui fait que l'en-tete degrade et la photo epousent les coins : sans lui, les deux
   * ressortent carres aux angles sur Android. */
  carte: {
    alignSelf: 'stretch',
    maxWidth: 420,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  entete: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  drapeau: { fontSize: 22 },
  croix: { width: 44, height: 44, marginVertical: -8, marginEnd: -8, alignItems: 'center', justifyContent: 'center' },
  croixRond: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  croixTexte: { color: '#FFFFFF', fontSize: 14, lineHeight: 18, fontWeight: '800' },
  enteteTextes: { flex: 1, marginStart: 10 },
  date: { color: '#F0B429', fontSize: 13, fontWeight: '700' },
  nom: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 1 },
  /* LA PHOTO EST DANS LA CARTE, et sa hauteur est ECRITE — c'est tout l'objet de la section B.
   * Le meme chiffre que la banniere, pour que les deux presentations ne se contredisent pas. */
  cadrePhoto: { height: 180, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.25)' },
  photo: { width: '100%', height: '100%' },
  sepia: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(112,66,20,0.18)' },
  corps: { padding: 12, color: '#333333', fontSize: 13, lineHeight: 18 },
  trait: { height: 1, backgroundColor: '#F0F0F0' },
  pied: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  colonneBarre: { flex: 1 },
  /* LE RAIL EST LA CASE, LA BARRE EST CE QUI LA REMPLIT. `transformOrigin` a gauche : sans lui
   * la barre retrecirait par les deux bouts, vers son centre, au lieu de se vider. */
  rail: { height: 4, borderRadius: 2, backgroundColor: '#EFEFEF', overflow: 'hidden' },
  barre: { height: 4, borderRadius: 2, backgroundColor: '#F0B429', transformOrigin: 'left' },
  compte: { marginTop: 3, color: '#999999', fontSize: 10 },
  bouton: {
    marginStart: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#1B5E20',
  },
  boutonAppuye: { opacity: 0.85 },
  boutonTexte: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
