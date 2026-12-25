/** The name itself, or with the first number that makes it free, such as "kitchen 2". */
export const freeName = (name: string, isTaken: (name: string) => boolean): string => {
  let next = name;
  for (let number = 2; isTaken(next); number += 1) {
    next = `${name} ${number}`;
  }
  return next;
};
