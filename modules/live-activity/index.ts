import { requireOptionalNativeModule } from 'expo';

/** Quello che si vede nella Dynamic Island. Gli stessi campi sono in LaminaAttributes.swift. */
export type LiveState = {
  speed: number; // km/h
  max: number; // km/h
  distance: number; // km
  drop: number; // m
  runs: number;
  lift: boolean;
  searching: boolean;
};

type Native = {
  /** false se le attività in tempo reale sono spente nelle Impostazioni. */
  start(startedAt: number, state: LiveState): Promise<boolean>;
  /** staleAt: da quando (ms) la velocità mostrata non vale più. 0: resta valida. */
  update(state: LiveState, staleAt: number): Promise<void>;
  end(): Promise<void>;
  /** "ended": l'ha chiusa iOS, che le tiene al massimo 8 ore. "none": non c'è, o l'ha tolta chi usa il telefono. */
  status(): Promise<'active' | 'ended' | 'none'>;
};

/** null in Expo Go, dove il modulo non c'è. */
export default requireOptionalNativeModule<Native>('LaminaLiveActivity');
