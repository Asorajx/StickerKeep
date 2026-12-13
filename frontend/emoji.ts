import { MAX_EMOJIS, parseEmojis } from '../shared/pack';

/* Common emojis that Telegram accepts on stickers: faces, hands, hearts, animals, food and things. */
const EMOJIS = `
😀 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 🤤 😴 😷 🤒 🤢 🤮 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😲 😳 🥺 😨 😰 😢 😭 😱 😖 😞 😓 😩 😤 😡 😠 🤬 😈 💀 💩 🤡 👻 👽 🤖
👍 👎 👌 ✌️ 🤞 🤟 🤘 👈 👉 👆 👇 ✋ 👋 🤙 💪 🙏 👏 🙌 🤝 👀 🙈 🙉 🙊
❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💖 💯 💢 💥 💫 💦 💨 💤
🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐺 🐴 🦄 🐝 🦋 🐢 🐍 🐙 🐬 🐳
🍎 🍓 🍉 🍌 🍕 🍔 🍟 🍜 🍣 🍙 🍪 🎂 🍰 🍩 🍫 🍭 ☕ 🧋 🍵 🍺
🎉 🎊 🎈 🎁 🏆 ⚽ 🏀 🎮 🎵 🎤 📷 💻 📱 💰 💡 🔥 ⭐ ✨ 🌈 ☀️ 🌙 ⚡ ❄️ 🌸 🌹 🍀 ✅ ❌ ❓ ❗
`
  .trim()
  .split(/\s+/);

const picker = document.createElement('div');
let field: HTMLInputElement;

picker.className = 'emoji-picker';
picker.popover = 'auto';
picker.setAttribute('role', 'group');
picker.setAttribute('aria-label', 'Emojis');

function mark() {
  const chosen = parseEmojis(field.value);

  for (const button of picker.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(chosen.includes(button.textContent!)));
  }
}

/* Adds the emoji to the box, or takes it out again. The box then reports the change as if it were typed. */
function choose(emoji: string) {
  const chosen = parseEmojis(field.value);
  const next = chosen.includes(emoji) ? chosen.filter((other) => other !== emoji) : [...chosen, emoji].slice(0, MAX_EMOJIS);

  field.value = next.join('');
  field.dispatchEvent(new Event('input'));
  mark();
}

picker.append(
  ...EMOJIS.map((emoji) => {
    const button = document.createElement('button');

    Object.assign(button, { type: 'button', textContent: emoji, onclick: () => choose(emoji) });
    return button;
  }),
);
document.body.append(picker);

/* Opens under the box, or above it when there is no room below. */
/* From the keyboard it takes the focus, and Escape hands it back. */
export function openPicker(input: HTMLInputElement, focus = false) {
  field = input;
  mark();
  picker.showPopover();

  const box = input.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = picker;
  const below = box.bottom + 6;

  picker.style.left = `${Math.max(8, Math.min(box.left, document.documentElement.clientWidth - width - 8))}px`;
  picker.style.top = `${Math.max(8, below + height > innerHeight ? box.top - height - 6 : below)}px`;

  if (focus) {
    picker.querySelector('button')!.focus();
  }
}

/* It would be left behind if the page or the pack scrolled. */
addEventListener('scroll', (event) => event.target !== picker && picker.hidePopover(), true);
