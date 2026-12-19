export interface User {
  email: string;
  isAnonymous?: boolean;
}

/** Identifiants d'un compte email. */
export interface Credentials {
  email: string;
  password: string;
}
