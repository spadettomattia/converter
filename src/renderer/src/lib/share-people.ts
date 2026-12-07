export type Person = { readonly email: string; readonly name: string | null }

export function displayName(person: Person): string {
  return person.name ?? person.email
}

export function firstName(person: Person): string {
  return person.name?.split(' ')[0] ?? person.email
}

export function joinNames(names: ReadonlyArray<string>): string {
  if (names.length <= 1) {
    return names[0] ?? ''
  }
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

export function samePerson(left: Person, right: Person): boolean {
  return left.email.toLowerCase() === right.email.toLowerCase()
}
