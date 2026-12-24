import "server-only";
import { randomInt } from "node:crypto";

/** A password an admin passes on, without look-alike characters. It is shown once, never stored. */
export const temporaryPassword = () => {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from({ length: 14 }, () => alphabet[randomInt(alphabet.length)]).join("");
};
