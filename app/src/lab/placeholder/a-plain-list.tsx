// Idea: the items as a plain bulleted list, the baseline every other variant is judged against.
import { items } from './data'

export function PlainList() {
  return (
    <ul className="list-disc space-y-1 pl-6">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}
