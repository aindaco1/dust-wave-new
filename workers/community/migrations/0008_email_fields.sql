-- Select only built-in questions on the existing single-owner placements.
-- Existing field choices, private drafts and previously queued mail stay intact.
UPDATE forms SET revision=revision+1, live=revision+1, mutation='0008-email-fields',
  draft=json_set(draft,'$.include',json((SELECT json_group_array(json_extract(value,'$.id'))
    FROM json_each(forms.draft,'$.fields') WHERE json_extract(value,'$.id') NOT GLOB 'f_*'))),
  updated=unixepoch()*1000
WHERE state='live' AND revision=live
  AND id IN (SELECT form_id FROM form_slots WHERE name IN ('contact','branded-content','survey'))
  AND draft=(SELECT definition FROM form_versions WHERE form_id=forms.id AND version=forms.live)
  AND json_extract(draft,'$.recipients')=json_array('alonso@dustwave.xyz')
  AND json_extract(draft,'$.include')='[]'
  AND NOT EXISTS (SELECT 1 FROM community_audit WHERE id='0008-email-fields-'||forms.id);

INSERT INTO form_versions(form_id,version,definition,created)
SELECT id,live,draft,updated FROM forms WHERE mutation='0008-email-fields'
ON CONFLICT(form_id,version) DO NOTHING;

INSERT INTO community_audit(id,actor,action,revision,created_at)
SELECT '0008-email-fields-'||id,'migration','form:publish:'||id,revision,updated
FROM forms WHERE mutation='0008-email-fields'
ON CONFLICT(id) DO NOTHING;
