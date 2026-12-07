-- The LLM pipelines that generated provisions (drafts, research agent, RAG
-- over document chunks) are removed. Publishers, documents and artifacts stay.

DROP TABLE IF EXISTS public.propl_draft_documents;
DROP TABLE IF EXISTS public.propl_provision_drafts;
DROP TABLE IF EXISTS public.resag_sources;
DROP TABLE IF EXISTS public.resag_researches;
DROP TABLE IF EXISTS public.sou_document_chunks;
