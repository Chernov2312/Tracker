import { beforeAll } from 'vitest';

// jsdom does not implement the browser's modal top layer or focus restoration.
// Keep only the open/close state here; keyboard trapping is checked in a browser.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    this.querySelector<HTMLButtonElement>('button')?.focus();
  };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
