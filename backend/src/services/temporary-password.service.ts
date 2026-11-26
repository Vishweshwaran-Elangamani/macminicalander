import { randomInt } from "node:crypto";

const uppercase = "ABCDEFGHJKLMNPQRSTUVWXYZ";

const lowercase = "abcdefghijkmnopqrstuvwxyz";

const numbers = "23456789";
const symbols = "@#$%";

const allCharacters = uppercase + lowercase + numbers + symbols;

function pickCharacter(characters: string): string {
  if (characters.length === 0) {
    throw new Error("Character source cannot be empty.");
  }

  const index = randomInt(0, characters.length);

  return characters.charAt(index);
}

function shuffle(characters: string[]): string[] {
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index + 1);

    const currentCharacter = characters.at(index);

    const swapCharacter = characters.at(swapIndex);

    if (currentCharacter === undefined || swapCharacter === undefined) {
      throw new Error("Password shuffle index was invalid.");
    }

    characters[index] = swapCharacter;

    characters[swapIndex] = currentCharacter;
  }

  return characters;
}

export function createTemporaryPassword(length = 14): string {
  if (!Number.isInteger(length) || length < 12 || length > 128) {
    throw new Error(
      "Temporary password length must be an integer between 12 and 128.",
    );
  }

  const characters: string[] = [
    pickCharacter(uppercase),
    pickCharacter(lowercase),
    pickCharacter(numbers),
    pickCharacter(symbols),
  ];

  while (characters.length < length) {
    characters.push(pickCharacter(allCharacters));
  }

  return shuffle(characters).join("");
}
