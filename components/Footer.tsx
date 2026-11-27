// components/Footer.tsx
import Link from 'next/link';

const Footer = () => {
  return (
    <footer className="bg-slate-900 text-white py-8 border-t border-slate-800">
      <div className="container mx-auto px-4 flex flex-col md:flex-row justify-between items-center">
        <p className="text-slate-400 text-sm mb-4 md:mb-0">
          &copy; {new Date().getFullYear()} Billetes del Mundo. Todos los derechos reservados.
        </p>
        <div className="flex space-x-6">
          <Link href="/" className="text-slate-300 hover:text-primary transition-colors duration-300">
            Billetes
          </Link>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
