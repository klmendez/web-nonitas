import './CashierHome.css';
import { sitePath } from '../../lib/sitePath';

export default function WelcomeBanner({ title = 'Nonitas Panda', description }: { title?: string; description?: string }) {
  return <section className="cash-welcome">
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
    <img src={sitePath('nonitas/carta/fresas-medianas.webp')} alt="" />
  </section>;
}
