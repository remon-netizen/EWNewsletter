#!/usr/bin/env ruby
# Checks every issue in _posts/ before the site is built, so a malformed issue
# stops the deploy instead of quietly breaking the issue page or the Analysis tab.
# Run from the repository root: ruby scripts/check_issues.rb
require 'yaml'
require 'date'

ROOT = File.expand_path('..', __dir__)
TAX = YAML.safe_load(File.read(File.join(ROOT, '_data/taxonomy.yml'), encoding: 'UTF-8'))
CONF = %w[confirmed reported claimed].freeze
SKIP = ['Bottom line', 'Watch list'].freeze
RU_SECTION = 'Russia-Ukraine war'
errors = []
numbers = {}

def plain(s)
  s.gsub(/[*_]/, '').strip
end

Dir[File.join(ROOT, '_posts/*.md')].sort.each do |path|
  name = File.basename(path)
  err = ->(msg) { errors << "#{name}: #{msg}" }
  text = File.read(path, encoding: 'UTF-8')
  m = text.match(/\A---\s*\n(.*?)\n---\s*\n(.*)\z/m)
  unless m
    err.call('no front matter')
    next
  end
  begin
    fm = YAML.safe_load(m[1], permitted_classes: [Date, Time]) || {}
  rescue Psych::Exception => e
    err.call("front matter is not valid YAML: #{e.message}")
    next
  end
  body = m[2]

  err.call('file name must be YYYY-MM-DD-issue-NNN.md') unless name =~ /\A\d{4}-\d{2}-\d{2}-issue-\d{3}\.md\z/
  err.call('layout must be issue') unless fm['layout'] == 'issue'
  %w[title issue].each { |k| err.call("missing #{k}") if fm[k].to_s.strip.empty? }
  err.call('missing description') if fm['description'].to_s.strip.empty? && fm['summary'].to_s.strip.empty?
  if fm['issue'].is_a?(Integer)
    err.call("issue #{fm['issue']} is also used by #{numbers[fm['issue']]}") if numbers[fm['issue']]
    numbers[fm['issue']] = name
    err.call('issue number does not match file name') unless name.end_with?(format('-issue-%03d.md', fm['issue']))
  else
    err.call('issue must be a whole number')
  end

  # News items in the body: paragraphs that start with a bold headline, outside Bottom line and Watch list
  body_items = []
  section = nil
  body.split(/\n{2,}/).each do |para|
    para = para.strip
    if (h = para.match(/\A##\s+(.+)\z/))
      section = h[1].strip
      next
    end
    next unless para.start_with?('**')
    next if section.nil? || SKIP.include?(section)
    head = para[/\A\*\*(.+?)\*\*/, 1]
    unless head
      err.call("unclosed bold headline in #{section}")
      next
    end
    title = plain(head).sub(/\.\z/, '')
    err.call("\"#{title}\": headline must end with a full stop") unless plain(head).end_with?('.')
    tags = para.scan(%r{<span class="tag">(\w+)</span>}).flatten
    err.call("\"#{title}\": needs exactly one confidence tag") unless tags.size == 1 && CONF.include?(tags.first)
    err.call("\"#{title}\": needs a Source: or Sources: line right below the text") unless para =~ /<\/span>\s*\nSources?: \[/
    body_items << { 'title' => title, 'section' => section, 'confidence' => tags.first }
  end
  err.call('no Bottom line section') unless body =~ /^## Bottom line\s*$/

  items = fm['items']
  unless items.is_a?(Array)
    err.call('front matter needs an items: list for the Analysis tab')
    next
  end
  if items.size != body_items.size
    err.call("items: has #{items.size} entries but the text has #{body_items.size} news items")
  end
  items.each_with_index do |it, i|
    where = "items[#{i}] \"#{it['title']}\""
    unless it.is_a?(Hash)
      err.call("#{where} is not a mapping")
      next
    end
    b = body_items[i]
    if b
      err.call("#{where}: title does not match the headline \"#{b['title']}\"") unless plain(it['title'].to_s) == b['title']
      err.call("#{where}: section should be \"#{b['section']}\"") unless it['section'] == b['section']
      err.call("#{where}: confidence should be #{b['confidence']}, as tagged in the text") unless it['confidence'] == b['confidence']
    end
    err.call("#{where}: unknown domain #{it['domain'].inspect}") unless TAX['domains'].key?(it['domain'].to_s)
    err.call("#{where}: unknown theatre #{it['theatre'].inspect} (one key from taxonomy theatres)") unless TAX['theatres'].key?(it['theatre'].to_s)
    if b && b['section'] == RU_SECTION && it['theatre'] != 'russia-ukraine'
      err.call("#{where}: items under \"#{RU_SECTION}\" need theatre: russia-ukraine")
    end
    tac = Array(it['tactics'])
    err.call("#{where}: needs 1 to 3 tactics") unless (1..3).cover?(tac.size)
    { 'tactics' => tac, 'actors' => Array(it['actors']), 'regions' => Array(it['regions']) }.each do |group, keys|
      err.call("#{where}: needs at least one of #{group}") if keys.empty?
      keys.each { |k| err.call("#{where}: unknown #{group} key #{k.inspect} (add it to _data/taxonomy.yml first)") unless TAX[group].key?(k.to_s) }
    end
    err.call("#{where}: systems must be a list") unless it['systems'].nil? || it['systems'].is_a?(Array)
    if it.key?('date')
      d = it['date'].to_s
      err.call("#{where}: date must look like \"YYYY-MM-DD\"") unless d =~ /\A\d{4}-\d{2}-\d{2}/
    end
  end
end

if errors.empty?
  puts "Issues OK (#{numbers.size} checked)"
else
  warn errors.map { |e| "ERROR #{e}" }
  exit 1
end
