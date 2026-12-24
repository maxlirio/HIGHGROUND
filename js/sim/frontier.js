// Shared by the council map and the server. An edge is one day's march.
// Indices follow the permanent town sites. Intermediate allied territory
// never extends the frontier beyond its own immediate neighbours.
export const SITES = [[66,246],[143,204],[430,60],[346,93],[65,55],[140,91],
  [434,257],[363,209],[245,38],[240,127],[242,267],[274,192]];
export const ROADS = [[0,1],[1,5],[5,4],[5,8],[8,9],[9,3],[3,2],[3,7],
  [7,6],[7,11],[11,10],[10,1],[1,9],[9,11]];
export function neighbours(w,target) {
  const ids=[];
  for (const [a,b] of ROADS) {
    const other=a===target?b:b===target?a:-1;
    if(w.cities[other])ids.push(other);
  }
  return ids;
}
export function approach(w,p,target) {
  return neighbours(w,target).find(i=>w.cities[i].owner===p);
}
export function canMarch(w,p,target) {
  const town=w.cities[target];
  return !!town && town.owner!==p && approach(w,p,target)!==undefined;
}
