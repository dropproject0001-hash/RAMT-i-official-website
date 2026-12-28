import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  listPublicProjects,
  listPublicUpdates,
  listPublicAlbums,
  listPublicAnnouncements,
} from '../../lib/repository';
import {
  INITIAL_SITE_SETTINGS,
  GENERATED_BANNERS,
  EXECUTIVE_COLLECTION_MEDIA,
} from '../../lib/seedData';
import type {
  ProjectRecord,
  UpdateRecord,
  AlbumRecord,
  AnnouncementRecord,
} from '../../lib/types';
import { useVisualConfig } from '../../contexts/VisualConfigContext';
import { VisualSectionRenderer } from '../../components/VisualSectionRenderer';
import type { PublicOutletContext } from '../../components/PublicLayout';

export const HomePage: React.FC = () => {
  const { settings, openSearch } = useOutletContext<PublicOutletContext>();
  const { config: visualConfig } = useVisualConfig();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      listPublicProjects(),
      listPublicUpdates(),
      listPublicAlbums(),
      listPublicAnnouncements(),
    ])
      .then(([p, u, a, ann]) => {
        if (!active) return;
        setProjects(p);
        setUpdates(u);
        setAlbums(a);
        setAnnouncements(ann);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const techPillars = settings?.techPillars || INITIAL_SITE_SETTINGS.techPillars || [];

  const getShowcaseCover = (proj: ProjectRecord): string => {
    const raw = proj.bannerUrl || proj.thumbnailUrl || '';
    if (
      proj.slug === 'auto-electric-lab-remastered-executive-edition' &&
      raw === EXECUTIVE_COLLECTION_MEDIA.bannerFlagship
    ) {
      return GENERATED_BANNERS.executiveStudio;
    }
    return raw || GENERATED_BANNERS.hero;
  };

  const sectionData = {
    projects,
    updates,
    albums,
    announcements,
    techPillars,
    loading,
    openSearch,
    getShowcaseCover,
  };

  return (
    <div>
      {visualConfig.sections.map((section, idx) => (
        <VisualSectionRenderer
          key={section.id}
          section={section}
          sectionIndex={idx}
          totalSections={visualConfig.sections.length}
          siteConfig={visualConfig}
          data={sectionData}
        />
      ))}
    </div>
  );
};
