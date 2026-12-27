import { Mail, ShieldCheck, FileText, HeartHandshake } from 'lucide-react';
import { motion } from 'framer-motion';

export type StaticPageId = 'about' | 'privacy' | 'terms' | 'contact';

interface StaticInfoPageProps {
  page: StaticPageId;
  onNavigate: (path: string) => void;
}

const CONTENT: Record<
  StaticPageId,
  {
    title: string;
    subtitle: string;
    icon: typeof Mail;
    sections: { heading: string; body: string }[];
  }
> = {
  about: {
    title: 'About Penny',
    subtitle: 'Collaborative saving built for trips, concerts, shared gifts, and solo goals.',
    icon: HeartHandshake,
    sections: [
      {
        heading: 'Built for real group plans',
        body: 'Group trips usually fall apart inside messy chat threads and spreadsheets. Penny turns any shared target into one clear room with automatic daily, weekly, and monthly splits.',
      },
      {
        heading: 'Shared rooms and private solo banks',
        body: 'Invite friends with a unique link or code when you want accountability, or open a private Personal Piggy Bank visible strictly to you for solo milestones.',
      },
      {
        heading: 'Transparent ledger by design',
        body: 'Every deposit, edit, and target adjustment is logged with timestamps. Penny currently operates as a simulated savings tracker—no real bank funds are held or transferred.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Clear, plain-language details on what Penny stores and how we protect it.',
    icon: ShieldCheck,
    sections: [
      {
        heading: 'What we collect',
        body: 'We store only the account details you provide (name, email, avatar color), your savings goals, membership records, and simulated contribution entries.',
      },
      {
        heading: 'Private personal piggy banks',
        body: 'Personal piggy banks are enforced on the server so only the owning account can view, edit, or delete them. Other members never see your solo goals.',
      },
      {
        heading: 'No financial credentials or ads',
        body: 'Penny never asks for bank passwords, card numbers, or UPI PINs. We do not sell personal data or run third-party advertising trackers.',
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    subtitle: 'Simple terms governing accounts, shared rooms, and simulated ledger tracking.',
    icon: FileText,
    sections: [
      {
        heading: 'Simulated savings ledger',
        body: 'All amounts and contribution logs inside Penny are for planning and tracking only. Penny is not a bank, payment processor, or licensed financial advisor.',
      },
      {
        heading: 'Respectful group spaces',
        body: 'Group owners control invitations, split modes, and role permissions. Please invite only people you know and keep goal descriptions respectful.',
      },
      {
        heading: 'Account control',
        body: 'You may update your profile, leave any shared group, or delete goals you own directly from Settings at any time.',
      },
    ],
  },
  contact: {
    title: 'Contact Penny',
    subtitle: 'Questions, feedback, or partnership inquiries — we actually read every note.',
    icon: Mail,
    sections: [
      {
        heading: 'Email support',
        body: 'Reach our team directly at hello@pennyapp.in for account help, feature requests, or bug reports. We typically reply within two business days.',
      },
      {
        heading: 'Security disclosures',
        body: 'If you discover a security or privacy concern, email security@pennyapp.in with a short reproduction note and we will investigate promptly.',
      },
      {
        heading: 'Community',
        body: 'Built for savers worldwide with native multi-currency formatting, equal and custom splits, and distraction-free goal rooms.',
      },
    ],
  },
};

export function StaticInfoPage({ page, onNavigate }: StaticInfoPageProps) {
  const data = CONTENT[page];
  const Icon = data.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col justify-center px-5 py-8 sm:px-8"
    >
      <div className="max-w-3xl">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#12102B] bg-[#FF7AAE] text-[#12102B]">
          <Icon className="h-6 w-6" strokeWidth={2.3} />
        </span>
        <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-[#12102B] sm:text-5xl">
          {data.title}
        </h1>
        <p className="mt-2.5 text-base font-medium text-[#3D3960] sm:text-lg">{data.subtitle}</p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {data.sections.map((s) => (
          <article
            key={s.heading}
            className="rounded-[24px] border-2 border-[#12102B] bg-white p-6"
          >
            <h2 className="font-display text-lg font-extrabold text-[#12102B]">{s.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#3D3960]">{s.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/calculator')}
          className="penny-btn penny-btn-pink px-6 py-2.5 text-sm"
        >
          Open calculator
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="penny-btn penny-btn-cream px-5 py-2.5 text-sm"
        >
          Back to home
        </button>
      </div>
    </motion.div>
  );
}
