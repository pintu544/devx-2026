import { walletPaymentAddress } from "./cardano.js";

const toggle = document.getElementById("wallet-toggle");
const picker = document.getElementById("wallet-picker");
const select = document.getElementById("wallet-provider");
const connect = document.getElementById("wallet-connect");
const status = document.getElementById("wallet-status");
const address = document.getElementById("wallet-address");
let wallets = [];

function setPickerOpen(open) {
  picker.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
}

toggle.addEventListener("click", () => {
  if (!picker.hidden) {
    setPickerOpen(false);
    return;
  }
  wallets = Object.entries(window.cardano ?? {})
    .filter(([, wallet]) => typeof wallet?.enable === "function");
  if (wallets.length === 0) {
    status.textContent = "No CIP-30 wallet detected. Enable a Cardano wallet extension and try again.";
    return;
  }
  select.replaceChildren(...wallets.map(([key, wallet], index) =>
    new Option(typeof wallet.name === "string" && wallet.name ? wallet.name : key, String(index)),
  ));
  setPickerOpen(true);
  select.focus();
});

picker.addEventListener("submit", async event => {
  event.preventDefault();
  const [key, wallet] = wallets[Number(select.value)];
  const name = select.selectedOptions[0]?.textContent || key;
  toggle.disabled = select.disabled = connect.disabled = true;
  address.hidden = true;
  address.textContent = "";
  toggle.textContent = "Connect wallet";
  status.textContent = `Waiting for ${name}…`;

  let connected = false;
  try {
    const api = await wallet.enable();
    const [networkId, hex] = await Promise.all([api.getNetworkId(), api.getChangeAddress()]);
    address.textContent = walletPaymentAddress(hex, networkId);
    address.hidden = false;
    status.textContent = networkId === 0
      ? `${name} connected on a Cardano testnet. Check preprod in your wallet.`
      : `${name} connected on mainnet. Switch to preprod for this workspace.`;
    toggle.textContent = "Change wallet";
    setPickerOpen(false);
    connected = true;
  } catch (error) {
    if (error?.code === -3) status.textContent = "Wallet connection declined. Try again when ready.";
    else if (error?.code === -4) status.textContent = "Wallet account changed. Connect again.";
    else status.textContent = "Could not read a payment address. Check your wallet and try again.";
  } finally {
    toggle.disabled = select.disabled = connect.disabled = false;
    (connected ? toggle : connect).focus();
  }
});
