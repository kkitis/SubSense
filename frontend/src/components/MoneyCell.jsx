import { displayMoney } from '../lib/money.js';

export default function MoneyCell({ value }) {
  return <td className="num">{displayMoney(value)}</td>;
}
