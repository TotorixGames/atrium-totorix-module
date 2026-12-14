// „Technische Details“: zeigt zusätzlich Rohwerte/IDs für Entwickler; wird im Browser gemerkt.
const KEY = 'totorix.dev';
export const dev = $state({
	on: typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1'
});
export const setDev = (on: boolean) => {
	dev.on = on;
	localStorage.setItem(KEY, on ? '1' : '0');
};
