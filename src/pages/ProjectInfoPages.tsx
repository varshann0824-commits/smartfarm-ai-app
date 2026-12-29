import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MessageSquare, ShieldCheck, Sprout } from 'lucide-react';
import { PageWrapper } from '@/components/PageWrapper';

const CONTACT_EMAIL = 'varshann0824@gmail.com';

function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h3 className="font-bold text-stone-900">{title}</h3>
      <div className="mt-2 space-y-2 text-sm leading-6 text-stone-600">{children}</div>
    </section>
  );
}

function FeatureLink({ to, title, description }: { to: string; title: string; description: string }) {
  return (
    <Link to={to} className="card flex items-center justify-between gap-4 transition hover:border-green-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600">
      <span>
        <span className="block font-semibold text-stone-900">{title}</span>
        <span className="mt-1 block text-sm text-stone-600">{description}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
    </Link>
  );
}

export function AboutSmartFarmPage() {
  return (
    <PageWrapper title="About SmartFarm AI">
      <div className="space-y-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#102b20] to-emerald-800 p-6 text-white">
          <Sprout className="h-9 w-9 text-lime-300" aria-hidden="true" />
          <h2 className="mt-3 text-2xl font-bold">Technology with farmers in mind.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/85">
            SmartFarm AI is a student-built digital farming assistant project. It brings together conversational assistance and practical farming information in one place, with the aim of making useful tools easier to explore.
          </p>
        </div>
        <InfoSection title="What we are building">
          <p>The project brings together tools such as a voice and text assistant, weather information, market-price information, crop guidance, crop-health features and links to farmer support resources.</p>
        </InfoSection>
        <InfoSection title="Our approach">
          <p>We aim to make the experience approachable, useful and transparent. We are still improving the project, and features or data availability may change as development continues.</p>
        </InfoSection>
        <InfoSection title="Important to know">
          <p>SmartFarm AI is an informational assistant, not a replacement for qualified agricultural experts, laboratory soil tests or official government information. Check important decisions with trusted local experts and official sources.</p>
        </InfoSection>
        <FeatureLink to="/feedback" title="Help us improve" description="Report a problem or share an idea." />
      </div>
    </PageWrapper>
  );
}

export function HowToUsePage() {
  const steps = [
    ['1. Choose your language', 'During the welcome setup, select a language you are comfortable using. You can review language preferences in Settings.'],
    ['2. Start with Talk to SmartFarm AI', 'Open Talk to SmartFarm AI and ask a clear question by voice or text. Include the crop, location, growth stage and symptoms when relevant. If a detail is missing, provide it rather than relying on a guess.'],
    ['3. Explore weather and safety', 'Open Weather to review available weather information for your selected location. Check Safety for relevant alerts and guidance when available.'],
    ['4. Check market information', 'Open Market Prices, choose the crop and review the displayed market information. Check the date, market and unit before using a price.'],
    ['5. Explore crop and farm tools', 'Use Crop Guidance for recommendations, Crop Health for image-based checks, Crop Monitoring for available monitoring features, and Farm Tasks to organize reminders.'],
    ['6. Verify important decisions', 'AI-generated suggestions and online data can be incomplete or delayed. Confirm pesticide, fertilizer, irrigation and other high-impact decisions with local agricultural experts or official guidance.'],
  ];
  return (
    <PageWrapper title="How to Use SmartFarm AI">
      <div className="space-y-4">
        <p className="text-sm leading-6 text-stone-600">A quick guide to exploring the main areas of the project. Available features and data can vary.</p>
        {steps.map(([title, description]) => (
          <InfoSection key={title} title={title}><p>{description}</p></InfoSection>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <FeatureLink to="/talk" title="Talk to SmartFarm AI" description="Ask a farming question." />
          <FeatureLink to="/dashboard" title="Open Dashboard" description="Explore the available tools." />
        </div>
      </div>
    </PageWrapper>
  );
}

export function WhySmartFarmPage() {
  return (
    <PageWrapper title="Why Use SmartFarm AI?">
      <div className="space-y-4">
        <div className="rounded-2xl bg-green-50 p-5 ring-1 ring-green-100">
          <h2 className="text-xl font-bold text-green-950">Explore useful farming tools in one place.</h2>
          <p className="mt-2 text-sm leading-6 text-green-900/80">SmartFarm AI is designed to make it easier to explore agricultural information and digital tools without jumping between many starting points.</p>
        </div>
        <InfoSection title="Ask questions naturally"><p>Use voice or text to ask questions and explore farming topics in supported languages.</p></InfoSection>
        <InfoSection title="Explore information together"><p>Review available weather, market-price, crop-guidance and crop-health tools from one project.</p></InfoSection>
        <InfoSection title="Find next steps"><p>Explore farmer support resources, scheme information, soil-testing guidance and farm-task tools where available.</p></InfoSection>
        <InfoSection title="Know the limitations"><p>SmartFarm AI is a developing project. It cannot guarantee crop outcomes, market prices, weather conditions or the accuracy of every AI response. Verify important information before acting.</p></InfoSection>
        <FeatureLink to="/how-to-use" title="See how it works" description="Read the step-by-step user guide." />
      </div>
    </PageWrapper>
  );
}

export function FAQPage() {
  const faqs = [
    ['Is SmartFarm AI a replacement for an agricultural officer?', 'No. It is an informational assistant and should not replace advice from qualified agricultural experts or official authorities.'],
    ['Can I ask questions by voice?', 'The Talk to SmartFarm AI page supports voice and text interactions where your browser, device and available services permit them.'],
    ['Are market prices guaranteed to be current?', 'No. Data availability and update times can vary. Check the displayed market, date, unit and original source before making a selling decision.'],
    ['Why might an AI answer be incomplete or incorrect?', 'AI can misunderstand a question or lack local context. Include crop and location details, ask a follow-up, and verify important advice with a trusted expert.'],
    ['What should I do if a feature is not working?', 'Try again later and share the page, what you were doing, the error message and your device/browser details through the Feedback & Report an Issue page. Do not include passwords or private account information.'],
    ['How can I contact the project team?', 'Email varshann0824@gmail.com or use the Feedback & Report an Issue page.'],
  ];
  return (
    <PageWrapper title="Frequently Asked Questions">
      <div className="space-y-3">
        {faqs.map(([question, answer]) => (
          <InfoSection key={question} title={question}><p>{answer}</p></InfoSection>
        ))}
        <FeatureLink to="/feedback" title="Still have a question?" description="Send us a question or report a problem." />
      </div>
    </PageWrapper>
  );
}

export function FeedbackPage() {
  const [type, setType] = useState('Report a technical issue');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [page, setPage] = useState('');
  const [device, setDevice] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = [
      'Hello SmartFarm AI team,',
      '',
      'Feedback type: ' + type,
      'Page or feature: ' + (page.trim() || 'Not specified'),
      'Device / browser: ' + (device.trim() || 'Not specified'),
      '',
      'Details:',
      details.trim(),
      '',
      'Thank you.',
    ].join('\n');
    const mailto = 'mailto:' + CONTACT_EMAIL
      + '?subject=' + encodeURIComponent(subject.trim() || 'SmartFarm AI feedback')
      + '&body=' + encodeURIComponent(body);
    window.location.href = mailto;
  };

  return (
    <PageWrapper title="Feedback & Report an Issue">
      <div className="space-y-4">
        <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
          <div className="flex items-center gap-2 font-bold text-green-950"><MessageSquare className="h-5 w-5" /> Help us make SmartFarm AI better</div>
          <p className="mt-2 text-sm leading-6 text-green-900/80">Found incorrect information, a technical issue, a confusing screen or a missing feature? Please tell us. Honest feedback and constructive criticism are welcome.</p>
          <p className="mt-3 text-sm font-semibold text-green-900">Your message will be prepared in your email app and addressed to {CONTACT_EMAIL}.</p>
        </div>
        <form onSubmit={handleSubmit} className="card space-y-4">
          <div>
            <label htmlFor="feedback-type" className="mb-1.5 block text-sm font-semibold text-stone-800">What would you like to share?</label>
            <select id="feedback-type" value={type} onChange={(event) => setType(event.target.value)} className="input-field">
              <option>Report a technical issue</option>
              <option>Report incorrect AI information</option>
              <option>Suggest an improvement</option>
              <option>Ask a question</option>
              <option>Share general feedback</option>
            </select>
          </div>
          <div>
            <label htmlFor="feedback-subject" className="mb-1.5 block text-sm font-semibold text-stone-800">Subject</label>
            <input id="feedback-subject" value={subject} onChange={(event) => setSubject(event.target.value)} className="input-field" placeholder="A short summary" />
          </div>
          <div>
            <label htmlFor="feedback-page" className="mb-1.5 block text-sm font-semibold text-stone-800">Which page or feature? (optional)</label>
            <input id="feedback-page" value={page} onChange={(event) => setPage(event.target.value)} className="input-field" placeholder="For example, Talk or Market Prices" />
          </div>
          <div>
            <label htmlFor="feedback-device" className="mb-1.5 block text-sm font-semibold text-stone-800">Device / browser (optional)</label>
            <input id="feedback-device" value={device} onChange={(event) => setDevice(event.target.value)} className="input-field" placeholder="For example, Android Chrome" />
          </div>
          <div>
            <label htmlFor="feedback-details" className="mb-1.5 block text-sm font-semibold text-stone-800">Tell us what happened or what we should improve</label>
            <textarea id="feedback-details" required minLength={10} rows={6} value={details} onChange={(event) => setDetails(event.target.value)} className="input-field resize-y" placeholder="What did you expect? What happened instead? Include steps to reproduce an issue if possible." />
          </div>
          <p className="text-xs leading-5 text-stone-500">Please do not include passwords, OTPs, private account details or sensitive personal information. Submitting opens your email app; this website does not store the report.</p>
          <button type="submit" className="btn btn-primary w-full sm:w-auto"><Mail className="h-4 w-4" /> Prepare email feedback</button>
        </form>
        <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 text-sm font-semibold text-green-800 hover:underline"><Mail className="h-4 w-4" /> Email us directly</a>
      </div>
    </PageWrapper>
  );
}
