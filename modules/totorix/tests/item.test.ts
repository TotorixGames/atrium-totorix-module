import { test } from 'vitest';
import assert from 'node:assert/strict';
import { itemLabel, readableItems } from '../server/item';

// Echte Blobs aus crates:openings.
const HEAD =
	'H4sIAAAAAAAA/03LPQ6DMAwG0I+fIhQmhHqZzj1DV2SCEZGIjRIz9DRcFUbe/hxQofuS0Y9TDirAcLYow4x3DMI+0WKffaM/p3Flmiu8vB5iAAoH5zXuKiyWHfpHSLqEjVvUQpHRmE5Tzve5AEcKOXNwAAAA';
const SWORD =
	'H4sIAAAAAAAA/4WTTW/UMBCGZ5uWhiBVgpZFCISMhAQHtNqPdPtxQlUviCKQkHqNHHuSWBvbK9vpUv4MF34DJ279Y0y2lKzaQnNy5p15xpp5nQBE8OCYB36KzitrALa/x7CmJDzVyqBwvAiHBkOFTgXM/MI6GcGGsI0JANBLIBFWz61BE/x92OqKauswoZTNHtxTgddKQAzrAb8GSI5RW8O+2KaOWxalwnrp+DnczH11rJDVWKKRFz8csg+1MiWyM6sZVqgpl6S/lI1FRde8BfPmqG7C7OKnUeWAfeSGeV6Gt2yBho7UgSAXv9omd6Nef5oX6Bi63HFRBVbxFqScZJLCXZ+7Sc/QGWwC+9ZodoI5GoIuUMzCYDC4Xh1D+91kbJ0sZ8PdOXsfUPdgPbe17K3MlX4hgX63GTSi4ibodmURPOwEikiabtsngsddvFAOM+7nKNqdb0Sw3Wm+4m5u0HtSkgh2OqUxuUM+uwSS9GSlaIE4JyFDWWKLpAuu9BOND1ZnkmwZw9YyhqYk+ZB8+VxYrzEo4Q/z2lp56cnMWG6UTuDR5yan+Rw1s5kKp7xu0MfACvIr4cjgV3Caqc5aj2YV9xW8G++mBeejicwPxDAd7svJOJ2O0vFI8iItJO5xsVdMcTQppqkYyVF6sDsc7skxT3F/mnN6FC//14Rci+2INiN48Y+8s6sXCGsx9G9Pgv5s6f9Mos/y1moWyWpETlaXsuQZrvGmX/p/HhABVrzqr/kF4DeRJwYJGgQAAA==';

test('itemLabel: Kopf mit Profil', () => assert.equal(itemLabel(HEAD), 'player_head von tobbss'));
test('itemLabel: Item mit Custom-Name', () =>
	assert.match(itemLabel(SWORD), /^„.+“ \(netherite_sword\)$/));
test('itemLabel: kaputter Blob wirft nicht', () =>
	assert.equal(itemLabel('H4sIkaputt'), 'Item (nicht lesbar)'));
test('readableItems: ersetzt nur den Blob', () =>
	assert.equal(readableItems(`item: ${HEAD}`), 'item: player_head von tobbss'));
test('readableItems: tief in Objekten, Dates bleiben', () => {
	const d = new Date(0);
	const r = readableItems({ rewards: [`item: ${HEAD}`, 'permission: x'], at: d });
	assert.deepEqual(r.rewards, ['item: player_head von tobbss', 'permission: x']);
	assert.equal(r.at, d);
});
