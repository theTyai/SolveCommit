import { useState } from 'react';
import { Link } from 'react-router';
import { useIndex } from '../data';
import { ShareCard } from './ShareCard';

/** Who the solves belong to: name, a line about them, and their profiles with how much is solved on each. */
export function Profile() {
  const { profile, problems, repo } = useIndex();
  const [noPicture, setNoPicture] = useState(false);
  if (!profile) return null;
  const solved = (platform) => problems.filter((p) => p.platform === platform).length;
  return (
    <header className="who">
      {profile.avatar && !noPicture ? (
        <img src={profile.avatar} alt="" width="72" height="72" referrerPolicy="no-referrer" onError={() => setNoPicture(true)} />
      ) : (
        <span className="who-letter" aria-hidden="true">{[...profile.name][0].toUpperCase()}</span>
      )}
      <div>
        <h1>{profile.name}</h1>
        {profile.bio && <p>{profile.bio}</p>}
        {(profile.links.length > 0 || repo) && (
          <ul aria-label="Profiles">
            {profile.links.map(({ id, label, url }) => (
              <li key={id}>
                <a href={url} target="_blank" rel="me noreferrer">{label}</a>
                {solved(id) > 0 && <span>{solved(id)} solved</span>}
                {id === 'codeforces' && profile.rating && <span>rated {profile.rating}</span>}
              </li>
            ))}
            {repo && <li><a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">Repository</a></li>}
          </ul>
        )}
      </div>
      {problems.length > 0 && (
        <p className="who-do">
          <Link className="btn" to="/resume">Résumé view</Link>
          <ShareCard />
        </p>
      )}
    </header>
  );
}
