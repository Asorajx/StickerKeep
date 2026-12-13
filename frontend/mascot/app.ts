import { createKeepi } from './keepi';

/* The one Keepi on the app's page. Other files tell it what has happened. */
export const keepi = createKeepi(document.querySelector('#keepi')!);
