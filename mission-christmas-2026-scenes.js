// Original AI-generated character scenes for Christmas 2026, cropped from the approved task illustration.
// Fictional people; no embedded UI, participant photos or external image calls.
const dimensions=Object.freeze({"worship":198,"table":190,"mascot":186,"card":181,"interpretation":191,"safety":180,"partnership":184});
export function christmasScene(kind){
 if(!Object.hasOwn(dimensions,kind))return '';
 const size=dimensions[kind];
 return `<img class="christmas-character-art" data-christmas-scene="${kind}" src="/mission/assets/christmas-2026-character-${kind}.jpg" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`;
}
