import Card from '../components/Card.jsx';
import PageHeader from '../components/PageHeader.jsx';
import PowerBiReport from '../components/PowerBiReport.jsx';

/** One page = one Power BI report, with the same header as every other page. */
export default function PowerBiPage({ title, subtitle, src, envName }) {
  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          src && (
            <a className="btn btn--secondary" href={src} target="_blank" rel="noreferrer">
              Open in Power BI
            </a>
          )
        }
      />
      <Card className="pbi-card">
        {src ? (
          <PowerBiReport title={title} src={src} />
        ) : (
          <p className="empty">
            The Power BI link is not set yet. Add {envName} to the .env.local file, then restart npm run dev.
          </p>
        )}
      </Card>
    </>
  );
}