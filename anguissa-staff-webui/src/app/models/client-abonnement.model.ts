export interface Abonnement {
  id?: number;
  clientId?: number;
  dateCreation?: string;
  activation?: string | null;
  expiration?: string | null;
  profilOffre?: string | null;
  commentaire?: string | null;
  puissanceSignal?: number | null;
}

export interface Client {
  id?: number;
  nom: string;
  prenom: string;
  positionGps?: string | null;
  email?: string | null;
  telephone: string;
  macAdresse?: string | null;
  desactive?: boolean;
  abonnements?: Abonnement[];
}

export type StatutAbonnementCode = 'VERT' | 'ORANGE' | 'ROUGE_CLAIR' | 'ROUGE_VIF';

export interface StatutAbonnementInfo {
  code: StatutAbonnementCode;
  libelle: string;
  joursRestants: number | null;
  pourcentageEcoule: number | null;
  dernierAbonnement: Abonnement | null;
}