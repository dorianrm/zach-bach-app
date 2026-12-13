// "1st", "2nd", "3rd", "4th": bingo places and crawl team places.
export const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
