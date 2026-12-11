// CIP-19 Shelley addresses use the original Bech32 checksum. Their encoded
// lengths can exceed BIP-173's 90-character limit.
const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function checksum(prefix, words) {
  const chars = Array.from(prefix, char => char.charCodeAt(0));
  const values = [...chars.map(char => char >> 5), 0, ...chars.map(char => char & 31), ...words];
  let sum = 1;
  for (const value of values) {
    const top = sum >>> 25;
    sum = ((sum & 0x1ffffff) << 5) ^ value;
    for (const [index, generator] of generators.entries()) {
      if ((top >>> index) & 1) sum ^= generator;
    }
  }
  return sum;
}

function convertBits(values, from, to, pad) {
  const mask = (1 << to) - 1;
  const result = [];
  let buffer = 0;
  let bits = 0;
  for (const value of values) {
    buffer = (buffer << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      result.push((buffer >>> bits) & mask);
    }
  }
  const trailing = (buffer << (to - bits)) & mask;
  if (pad && bits > 0) result.push(trailing);
  if (!pad && (bits >= from || trailing !== 0)) throw new Error("Invalid address padding.");
  return result;
}

function decodeAddress(value) {
  if (value !== value.toLowerCase() && value !== value.toUpperCase()) {
    throw new Error("Use the exact address without mixing upper- and lowercase letters.");
  }
  const address = value.toLowerCase();
  const split = address.lastIndexOf("1");
  const prefix = address.slice(0, split);
  if (prefix !== "addr_test" && prefix !== "addr") {
    throw new Error("Enter a Cardano payment address or a 56-character payment key hash.");
  }
  const words = Array.from(address.slice(split + 1), char => alphabet.indexOf(char));
  if (words.length <= 6 || words.includes(-1) || checksum(prefix, words) !== 1) {
    throw new Error("Check the payment address checksum and try again.");
  }
  const bytes = convertBits(words.slice(0, -6), 5, 8, false);
  const { network, type } = inspectAddress(bytes);
  if (prefix !== (network === 0 ? "addr_test" : "addr")) {
    throw new Error("The address prefix and network do not match.");
  }
  return { network, type, bytes };
}

function validPointer(pointer) {
  let numbers = 0;
  let next = 0;
  while (next < pointer.length && numbers < 3) {
    if (pointer[next] === 128) return false;
    while (pointer[next] >= 128) next += 1;
    if (next === pointer.length) return false;
    next += 1;
    numbers += 1;
  }
  return numbers === 3 && next === pointer.length;
}

function inspectAddress(bytes) {
  const type = bytes[0] >> 4;
  const network = bytes[0] & 15;
  const validLength = type < 4 ? bytes.length === 57 :
    type < 6 ? bytes.length >= 32 && validPointer(bytes.slice(29)) :
    type < 8 && bytes.length === 29;
  if (!validLength || (network !== 0 && network !== 1)) {
    throw new Error("Enter a supported Shelley payment address.");
  }
  return { network, type };
}

export function paymentKeyHash(value) {
  const trimmed = value.trim();
  if (/^[a-f0-9]{56}$/i.test(trimmed)) return trimmed.toLowerCase();
  const { network, type, bytes } = decodeAddress(trimmed);
  if (network !== 0) throw new Error("Use a Cardano testnet payment address.");
  if (type % 2 !== 0) throw new Error("Use a payment key address rather than a script address.");
  return bytes.slice(1, 29).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/** CIP-30 returns the raw address bytes as hexadecimal. */
export function walletPaymentAddress(hex, networkId) {
  if (typeof hex !== "string" || !/^(?:[0-9a-f]{2})+$/i.test(hex)) {
    throw new Error("The wallet did not return a valid payment address.");
  }
  const bytes = hex.match(/../g).map(byte => Number.parseInt(byte, 16));
  const { network } = inspectAddress(bytes);
  if (network !== networkId) throw new Error("The wallet address and network do not match.");

  const prefix = network === 0 ? "addr_test" : "addr";
  const words = convertBits(bytes, 8, 5, true);
  const sum = checksum(prefix, [...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checkWords = Array.from({ length: 6 }, (_, i) => (sum >>> (5 * (5 - i))) & 31);
  return prefix + "1" + words.concat(checkWords).map(word => alphabet[word]).join("");
}
