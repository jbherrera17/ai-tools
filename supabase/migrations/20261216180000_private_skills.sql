DROP POLICY IF EXISTS "Public read skill_sources" ON public.skill_sources;
DROP POLICY IF EXISTS "Service full access skill_sources" ON public.skill_sources;
DROP POLICY IF EXISTS "Public read skill_registry" ON public.skill_registry;
DROP POLICY IF EXISTS "Service full access skill_registry" ON public.skill_registry;
DROP POLICY IF EXISTS "Public read skill_versions" ON public.skill_versions;
DROP POLICY IF EXISTS "Service full access skill_versions" ON public.skill_versions;
DROP POLICY IF EXISTS "Public read skill_matches" ON public.skill_matches;
DROP POLICY IF EXISTS "Service full access skill_matches" ON public.skill_matches;
DROP POLICY IF EXISTS "Public read skill_adoptions" ON public.skill_adoptions;
DROP POLICY IF EXISTS "Service full access skill_adoptions" ON public.skill_adoptions;
DROP POLICY IF EXISTS "Public read skill_dependencies" ON public.skill_dependencies;
DROP POLICY IF EXISTS "Service full access skill_dependencies" ON public.skill_dependencies;

REVOKE ALL ON public.skill_sources, public.skill_registry, public.skill_versions,
    public.skill_matches, public.skill_adoptions, public.skill_dependencies,
    public.skill_stats, public.skill_version_stats, public.skill_match_stats,
    public.skill_dependency_graph, public.skill_dependent_count
FROM PUBLIC, anon, authenticated;
