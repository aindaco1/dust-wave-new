-- Upgrade only the original inbox-only Survey. Preserve edits, history and past entries.
UPDATE forms SET revision=3, live=3, mutation='0007-survey-notifications',
  draft=json_set(draft,'$.recipients',json_array('alonso@dustwave.xyz')),
  updated=unixepoch()*1000
WHERE id=(SELECT form_id FROM form_slots WHERE name='survey' AND revision=1)
  AND revision=2 AND live=2 AND state='live'
  AND draft=(SELECT definition FROM form_versions WHERE form_id=forms.id AND version=2)
  AND json_extract(draft,'$.recipients')='[]' AND json_extract(draft,'$.include')='[]'
  AND NOT EXISTS (SELECT 1 FROM form_versions WHERE form_id=forms.id AND version=3)
  AND EXISTS (SELECT 1 FROM community_admin_directory, json_each(users)
    WHERE json_extract(value,'$.email')='alonso@dustwave.xyz' AND json_extract(value,'$.role')='super_admin');

INSERT INTO form_versions(form_id,version,definition,created)
SELECT id,live,draft,updated FROM forms WHERE mutation='0007-survey-notifications'
ON CONFLICT(form_id,version) DO NOTHING;

INSERT INTO community_audit(id,actor,action,revision,created_at)
SELECT '0007-survey-notifications','migration','form:publish:'||id,revision,updated
FROM forms WHERE mutation='0007-survey-notifications'
ON CONFLICT(id) DO NOTHING;
