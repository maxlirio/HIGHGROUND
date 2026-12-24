// Stable town indices are shared by the council, saved orders and the siege sites.
// The first twelve towns and their roads belong to the original six players.
export const FREE=-1;
export const BONUS={gold:30,grain:30,timber:25,iron:6,horses:4};
const atlas=[
  ["Harrow","gold",293,436],["Westford","grain",312,335],
  ["Tor Knap","gold",668,134],["Redbank","timber",648,231],
  ["Crake Gill","gold",294,138],["High Fell","grain",317,237],
  ["Dunmere","gold",668,437],["Fenwick","timber",636,336],
  ["Aldwick","gold",475,130],["Oakbridge","timber",474,226],
  ["Greywatch","gold",471,443],["Eastgate","grain",480,345],
  ["Hazelwood","timber",102,39],["Ironbeck","iron",250,46],
  ["Kiln Crag","iron",402,35],["Longmead","horses",555,42],
  ["Black Tor","iron",713,36],["Wheatley","grain",855,45],
  ["Foxmere","horses",140,137],["Colt Hill","horses",825,135],
  ["Pinehurst","timber",185,232],["Goldwater","gold",779,238],
  ["Barley End","grain",181,338],["Fir Bank","timber",779,334],
  ["Greenfold","horses",142,434],["Saddleby","horses",827,433],
  ["Kingsport","gold",98,538],["Red Forge","iron",247,535],
  ["Ore Hill","iron",397,544],["Hayfield","horses",557,538],
  ["Deepdelve","iron",712,533],["Woodrush","timber",858,541],
  ["Crow Mill","grain",62,225],["Silverside","gold",62,344],
  ["New Quay","gold",899,229],["Rye Vale","grain",898,342]
];
export const SITES=atlas.map(([, ,x,y])=>[x,y]);
export const TOWNS=atlas.map(([name,resource])=>({name,resource}));
export const ROADS=[
  [0,1],[1,5],[5,4],[5,8],[8,9],[9,3],[3,2],[3,7],[7,6],[7,11],[11,10],[10,1],[1,9],[9,11],
  [12,13],[13,14],[14,15],[15,16],[16,17],[17,19],[19,34],[34,35],[35,25],[25,31],
  [31,30],[30,29],[29,28],[28,27],[27,26],[26,24],[24,33],[33,32],[32,18],[18,12],
  [18,20],[20,22],[22,24],[19,21],[21,23],[23,25],[20,32],[22,33],[21,34],[23,35],
  [4,18],[4,13],[8,14],[8,15],[2,16],[2,19],[5,20],[3,21],[1,22],[7,23],
  [0,24],[0,27],[10,28],[10,29],[6,30],[6,25],[18,13],[19,16],[24,27],[25,30]
];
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

// Each route starts on friendly soil. Never suggest marching through a
// protected capital. The host still validates each individual march.
export function supplyRoutes(w,p,resource) {
  const queue=[],seen=new Set(),routes=[];
  w.cities.forEach((town,i)=>{
    if(town.owner===p){queue.push([i]);seen.add(i);}
  });
  for(const route of queue) {
    for(const next of neighbours(w,route.at(-1))) {
      const town=w.cities[next];
      if(seen.has(next)||town.capital)continue;
      seen.add(next);
      const path=[...route,next];
      queue.push(path);
      if(town.resource===resource)routes.push(path);
    }
  }
  return routes;
}
