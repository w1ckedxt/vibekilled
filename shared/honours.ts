// A throwaway title, never an identity. The room number mixes the list up on each opening.
const honours = [
  'Acting Head of Laundry', 'Minister of Unfinished Builds', 'Keeper of the Refresh Key',
  'Undersecretary for Touching Grass', 'Senior Waiting Engineer', 'Director of Looking Out the Window',
  'Deputy Chief of Doing Nothing', 'Custodian of the Last Good Commit', 'Interim Human Intelligence',
  'Official Witness to the Spinner', 'Ambassador to the Outside', 'Principal Tea Consultant',
  'Head of Manual Typing', 'First Lord of the Loading Bar', 'Distinguished Fellow of Going for a Walk',
  'Vice President of Trying Again', 'Chair of the Emergency Snack Committee',
];
export function honour(room:number, name:string) {
  let n=room;
  for(const char of name) n=(n*31+char.charCodeAt(0))>>>0;
  return honours[n%honours.length];
}
