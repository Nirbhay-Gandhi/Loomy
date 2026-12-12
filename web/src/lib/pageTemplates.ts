/* ============================================================
   pageTemplates.ts — the saved bodies of the seeded note pages,
   copied 1:1 from the prototype's <template> blocks (GLM_v4.html).

   This is mock DATA, not UI code: when the real backend arrives the
   page body comes from GET /api/v1/pages/:id/content (as markdown,
   per the design doc §4.4) and this file dies with the rest of
   mockData. Markup is injected with dangerouslySetInnerHTML — safe
   here because the strings are static and reviewed, never user input
   (user-typed HTML round-trips through the contenteditable as-is,
   same trust level as the prototype).

   Interactive bits inside the bodies stay as plain attributes and are
   handled by delegated listeners in PageView (exactly the classes the
   prototype used):
     [data-page]   → link chips / page cards that navigate
     [data-task]   → checklist rows (click toggles .on)
     .copy-code    → copies the <pre><code> text to the clipboard
   ============================================================ */

export const PAGE_TEMPLATES: Record<string, string> = {
  /* ---------- DSA workspace ---------- */
  idx: `
  <p>This is the index page for every topic I study. Each <b>child page</b> holds theory, pattern summaries and a must-solve list. Anything carrying the <img class="le-icon" data-icon="code" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 -960 960 960'%3E%3Cpath d='m193-479 155 155q11 11 11 28t-11 28q-11 11-28 11t-28-11L108-452q-6-6-8.5-13T97-480q0-8 2.5-15t8.5-13l184-184q12-12 28.5-12t28.5 12q12 12 12 28.5T349-635L193-479Zm574-2L612-636q-11-11-11-28t11-28q11-11 28-11t28 11l184 184q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L668-268q-12 12-28 11.5T612-269q-12-12-12-28.5t12-28.5l155-155Z'/%3E%3C/svg%3E"> icon is a <b>micro-app page</b> — an embedded app with its own storage, generated from a prompt template. Everything else is an editable note page with the <img class="le-icon" data-icon="description" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 -960 960 960'%3E%3Cpath d='M360-240h240q17 0 28.5-11.5T640-280q0-17-11.5-28.5T600-320H360q-17 0-28.5 11.5T320-280q0 17 11.5 28.5T360-240Zm0-160h240q17 0 28.5-11.5T640-440q0-17-11.5-28.5T600-480H360q-17 0-28.5 11.5T320-440q0 17 11.5 28.5T360-400ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h287q16 0 30.5 6t25.5 17l194 194q11 11 17 25.5t6 30.5v447q0 33-23.5 56.5T720-80H240Zm280-560v-160H240v640h480v-440H560q-17 0-28.5-11.5T520-640ZM240-800v200-200 640-640Z'/%3E%3C/svg%3E"> icon.</p>
  <div class="callout callout-info" data-callout-type="info"><b>How this workspace works.</b> Note pages are Tiptap documents saved as markdown. Micro-app pages run in a sandboxed iframe on an isolated origin — they never touch the main database. In the tree: file icon = editable page, code icon = micro-app.</div>
  <h2>How I use these notes</h2>
  <ol>
    <li>Read the topic page and its pattern summary first.</li>
    <li>Solve the must-solve list inside the <b>Question Tracker</b> app — it schedules reviews automatically.</li>
    <li>Open a visualizer when a pattern clicks better with a picture.</li>
  </ol>
  <h2>Revision checklist</h2>
  <ul><li data-checked="true"><input type="checkbox" checked><p>15 easy problems per topic before moving on</p></li></ul>
  <ul><li><input type="checkbox"><p>Revisit every &ldquo;Revisit&rdquo; problem within 7 days</p></li></ul>
  <ul><li><input type="checkbox"><p>Write one pattern summary per topic</p></li></ul>
  <h2>Child pages</h2>
  <div class="pagecards">
    <button class="pcard" data-page="arr"><span class="msr pi ic-file">description</span><span class="pt"><b>1.1 Arrays &amp; Hashing</b><small>Updated yesterday &middot; 24 problems tracked</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="dp"><span class="msr pi ic-file">description</span><span class="pt"><b>1.2 Dynamic Programming</b><small>Updated Dec 3 &middot; 18 problems tracked</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="grd"><span class="msr pi ic-file">description</span><span class="pt"><b>1.3 Greedy Algorithms</b><small>Updated Nov 29</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="trk"><span class="msr pi ic-code">code</span><span class="pt"><b>DSA Question Tracker</b><small>Own storage container &middot; schedules reviews</small></span><span class="msr go">chevron_right</span></button>
  </div>
  <h2>Progress</h2>
  <table>
    <thead><tr><th>Topic</th><th>Solved</th><th>Target</th><th>Status</th></tr></thead>
    <tbody>
      <tr><td>Arrays &amp; Hashing</td><td>38</td><td>45</td><td><span class="st st-solved">On track</span></td></tr>
      <tr><td>Dynamic Programming</td><td>21</td><td>40</td><td><span class="st st-revisit">Behind</span></td></tr>
      <tr><td>Greedy Algorithms</td><td>9</td><td>20</td><td><span class="st st-new">Not started</span></td></tr>
    </tbody>
  </table>
  <h2>Pattern template — sliding window</h2>
  <pre><code class="language-python"><span class="k">def</span> <span class="fn">longest_substring</span>(s: <span class="ty">str</span>) -&gt; <span class="ty">int</span>:
    seen = {}                        <span class="cm"># char -&gt; last index</span>
    best = left = <span class="nu">0</span>
    <span class="k">for</span> right, ch <span class="k">in</span> <span class="fn">enumerate</span>(s):
        <span class="k">if</span> ch <span class="k">in</span> seen <span class="k">and</span> seen[ch] &gt;= left:
            left = seen[ch] + <span class="nu">1</span>    <span class="cm"># jump the window start</span>
        seen[ch] = right
        best = <span class="fn">max</span>(best, right - left + <span class="nu">1</span>)
    <span class="k">return</span> best</code></pre>
  <div class="callout callout-warn" data-callout-type="warn"><b>Don't skip reviews.</b> The tracker pushes unsolved review items to the ToDo tab after 3 missed days.</div>`,

  arr: `
  <p>The foundation topic. Most patterns here reappear everywhere else — especially <b>two pointers</b> and <b>prefix sums</b>.</p>
  <h2>Core patterns</h2>
  <ul>
    <li><b>Two pointers</b> — sorted input, meet in the middle</li>
    <li><b>Sliding window</b> — longest / shortest substring with a condition</li>
    <li><b>Prefix sum</b> — range queries in <code>O(1)</code> after <code>O(n)</code> prep</li>
    <li><b>Hash map</b> — seen values, counts, indexes</li>
  </ul>
  <h2>Canonical solution — two sum</h2>
  <pre><code class="language-python"><span class="k">def</span> <span class="fn">two_sum</span>(nums: <span class="ty">list</span>[<span class="ty">int</span>], target: <span class="ty">int</span>) -&gt; <span class="ty">tuple</span>[<span class="ty">int</span>, <span class="ty">int</span>]:
    seen = {}                              <span class="cm"># value -&gt; index</span>
    <span class="k">for</span> i, x <span class="k">in</span> <span class="fn">enumerate</span>(nums):
        <span class="k">if</span> target - x <span class="k">in</span> seen:
            <span class="k">return</span> seen[target - x], i
        seen[x] = i
    <span class="k">return</span> -<span class="nu">1</span>, -<span class="nu">1</span></code></pre>
  <h2>Must-solve list</h2>
  <ul><li><input type="checkbox"><p>Contains duplicate</p></li></ul>
  <ul><li><input type="checkbox"><p>Two sum</p></li></ul>
  <ul><li><input type="checkbox"><p>Longest substring without repeating characters</p></li></ul>
  <ul><li><input type="checkbox"><p>Trapping rain water</p></li></ul>
  <div class="callout callout-tip" data-callout-type="tip"><b>Track these in the app.</b> Mark each one Solved or Revisit in the <button class="link-chip" data-page="trk" style="vertical-align:middle"><span class="msr">code</span>Question Tracker</button> — it schedules the review dates.</div>`,

  dp: `
  <p>DP = recursion + not computing twice. Always <b>define the state</b> before writing code — what does <code>best(i)</code> mean?</p>
  <h2>Pattern families</h2>
  <ul>
    <li><b>Memo &rarr; tab</b> — top-down first, convert if recursion depth hurts</li>
    <li><b>Knapsack family</b> — pick / skip with capacity</li>
    <li><b>LIS family</b> — best-so-far over earlier elements</li>
    <li><b>Interval DP</b> — split points, <code>dp[l][r]</code></li>
  </ul>
  <h2>Canonical solution — house robber (memo)</h2>
  <pre><code class="language-python"><span class="k">from</span> functools <span class="k">import</span> lru_cache

<span class="k">def</span> <span class="fn">rob</span>(nums: <span class="ty">list</span>[<span class="ty">int</span>]) -&gt; <span class="ty">int</span>:
    <span class="nd">@lru_cache</span>(maxsize=<span class="k">None</span>)
    <span class="k">def</span> <span class="fn">best</span>(i: <span class="ty">int</span>) -&gt; <span class="ty">int</span>:
        <span class="k">if</span> i &gt;= <span class="fn">len</span>(nums):
            <span class="k">return</span> <span class="nu">0</span>
        <span class="k">return</span> <span class="fn">max</span>(nums[i] + best(i + <span class="nu">2</span>), best(i + <span class="nu">1</span>))
    <span class="k">return</span> best(<span class="nu">0</span>)</code></pre>
  <div class="callout callout-info" data-callout-type="info"><b>Rule of thumb.</b> If the brute force is exponential and subproblems repeat, it is DP. Draw the state transition before typing.</div>`,

  grd: `
  <p>Greedy works when a <b>local optimum implies the global optimum</b> — usually provable by exchange argument. If you can't prove it, it's probably DP in disguise.</p>
  <h2>Classics</h2>
  <ul>
    <li>Interval scheduling — sort by <b>end</b> time</li>
    <li>Jumps game — furthest reach</li>
    <li>Huffman-style merge costs — min-heap</li>
  </ul>
  <div class="callout callout-warn" data-callout-type="warn"><b>Still to write.</b> Add the exchange-argument proof template and 5 must-solve problems.</div>`,

  grf: `
  <p>Graphs are just <b>adjacency lists plus a traversal</b>. Master BFS and DFS and 60% of the topic is done. The visualizer below makes queue vs stack order obvious.</p>
  <h2>Child pages</h2>
  <div class="pagecards">
    <button class="pcard" data-page="bfs"><span class="msr pi ic-code">code</span><span class="pt"><b>3.1 BFS/DFS Visualizer</b><small>Own storage container &middot; step through traversals</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="dsu"><span class="msr pi ic-file">description</span><span class="pt"><b>3.2 Disjoint Set (DSU)</b><small>Updated Nov 20</small></span><span class="msr go">chevron_right</span></button>
  </div>
  <div class="callout callout-tip" data-callout-type="tip"><b>BFS &rarr; shortest path in unweighted graphs.</b> DFS &rarr; topological order, cycles, components. When weights appear, Dijkstra or DSU take over.</div>`,

  dsu: `
  <p>DSU answers <b>&ldquo;are these in the same group?&rdquo;</b> in near-constant time. Two tricks make it fast: path compression and union by rank.</p>
  <pre><code class="language-python"><span class="k">class</span> <span class="ty">DSU</span>:
    <span class="k">def</span> <span class="fn">__init__</span>(self, n: <span class="ty">int</span>):
        self.parent = <span class="fn">list</span>(<span class="fn">range</span>(n))
        self.rank = [<span class="nu">0</span>] * n

    <span class="k">def</span> <span class="fn">find</span>(self, x: <span class="ty">int</span>) -&gt; <span class="ty">int</span>:
        <span class="k">while</span> self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]  <span class="cm"># path halving</span>
            x = self.parent[x]
        <span class="k">return</span> x</code></pre>
  <div class="callout callout-ok" data-callout-type="ok"><b>Practice goal.</b> 5 problems: redundant connection, accounts merge, number of islands II.</div>`,

  pat: `
  <p>Cross-topic patterns worth drilling before any interview. Tick items off as they feel automatic.</p>
  <h2>Two pointers</h2>
  <ul><li><input type="checkbox"><p>Valid palindrome</p></li></ul>
  <ul><li><input type="checkbox"><p>3Sum</p></li></ul>
  <ul><li><input type="checkbox"><p>Container with most water</p></li></ul>
  <h2>Binary search on answer</h2>
  <ul><li><input type="checkbox"><p>Koko eating bananas</p></li></ul>
  <ul><li><input type="checkbox"><p>Split array largest sum</p></li></ul>
  <h2>Monotonic stack</h2>
  <ul><li><input type="checkbox"><p>Daily temperatures</p></li></ul>
  <ul><li><input type="checkbox"><p>Next greater element I</p></li></ul>`,

  /* ---------- Data Engineering workspace ---------- */
  af: `
  <p>Central page for everything Airflow on the team: cluster conventions, environment layout, and links to each region's DAGs. Every DAG lives in its own child page so the diff history stays readable.</p>
  <h2>Environments</h2>
  <table>
    <thead><tr><th>Environment</th><th>Cluster</th><th>Scheduler</th><th>Python</th></tr></thead>
    <tbody>
      <tr><td>dev</td><td>airflow-dev (E2)</td><td>2 &times; n1-standard-2</td><td>3.12</td></tr>
      <tr><td>prod</td><td>airflow-prod (E2)</td><td>4 &times; n1-standard-4</td><td>3.12</td></tr>
    </tbody>
  </table>
  <div class="callout callout-info" data-callout-type="info"><b>Conventions.</b> One DAG file per pipeline, region suffix in the id (<code>apac_loads</code>, <code>emea_loads</code>), and every task sets <code>retries=2</code> with <code>retry_delay=5m</code>.</div>
  <h2>Child pages</h2>
  <div class="pagecards">
    <button class="pcard" data-page="dags"><span class="msr pi ic-file">description</span><span class="pt"><b>Air Flow DAGs</b><small>Region load pipelines &middot; 4 child pages</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="dep"><span class="msr pi ic-file">description</span><span class="pt"><b>AirFlow Dependency Graph</b><small>Which DAG waits on which</small></span><span class="msr go">chevron_right</span></button>
    <button class="pcard" data-page="refs"><span class="msr pi ic-file">description</span><span class="pt"><b>AirFlow Reference Docs</b><small>Best practices &amp; style guide</small></span><span class="msr go">chevron_right</span></button>
  </div>`,

  dags: `
  <p>The four region load pipelines. All of them follow the same skeleton: <b>extract from source &rarr; land raw files &rarr; load to Big Query &rarr; validate row counts</b>. The template below is the shared base every regional DAG imports.</p>
  <h2>Shared DAG skeleton</h2>
  <pre><code class="language-python"><span class="k">from</span> airflow <span class="k">import</span> DAG
<span class="k">from</span> airflow.operators.python <span class="k">import</span> PythonOperator
<span class="k">from</span> datetime <span class="k">import</span> timedelta

<span class="k">def</span> <span class="fn">make_load_dag</span>(region: <span class="ty">str</span>, schedule: <span class="ty">str</span>) -&gt; <span class="ty">DAG</span>:
    <span class="k">with</span> DAG(
        dag_id=<span class="s2">f"{region}_loads"</span>,
        schedule=schedule,
        default_args={<span class="s2">"retries"</span>: <span class="nu">2</span>, <span class="s2">"retry_delay"</span>: timedelta(minutes=<span class="nu">5</span>)},
        catchup=<span class="k">False</span>,
    ) <span class="k">as</span> dag:
        PythonOperator(task_id=<span class="s2">"extract"</span>, python_callable=extract, op_kwargs={<span class="s2">"region"</span>: region})
        PythonOperator(task_id=<span class="s2">"load_bq"</span>,   python_callable=load_bq,   op_kwargs={<span class="s2">"region"</span>: region})
        <span class="k">return</span> dag</code></pre>
  <h2>Region overview</h2>
  <table>
    <thead><tr><th>DAG</th><th>Schedule</th><th>Owner</th><th>Status</th></tr></thead>
    <tbody>
      <tr><td>APAC LOADS</td><td>30 1 * * *</td><td>data-eng-apac</td><td><span class="st st-solved">Healthy</span></td></tr>
      <tr><td>EMEA LOADS</td><td>30 2 * * *</td><td>data-eng-emea</td><td><span class="st st-solved">Healthy</span></td></tr>
      <tr><td>MANUAL UPLOADS</td><td>@once</td><td>data-eng</td><td><span class="st st-revisit">On demand</span></td></tr>
    </tbody>
  </table>`,

  apac: `
  <p>APAC region load: pulls the daily extracts from the Singapore SFTP drop, lands them in <code>gs://raw-apac</code>, then loads to the <code>apac</code> Big Query dataset. Runs at 01:30 UTC, right after the source system closes its batch window.</p>
  <pre><code class="language-python">apac = make_load_dag(region=<span class="s2">"apac"</span>, schedule=<span class="s2">"30 1 * * *"</span>)

<span class="k">with</span> apac:
    validate = PythonOperator(
        task_id=<span class="s2">"validate_counts"</span>,
        python_callable=check_row_counts,
        op_kwargs={<span class="s2">"dataset"</span>: <span class="s2">"apac"</span>, <span class="s2">"min_rows"</span>: <span class="nu">10_000</span>},
    )
    apac.get_task(<span class="s2">"load_bq"</span>) &gt;&gt; validate</code></pre>
  <div class="callout callout-warn" data-callout-type="warn"><b>Late extracts.</b> If the SFTP drop is late, the extract task retries twice then pages the on-call engineer — do not widen the retry window, it backs up the EMEA load.</div>`,

  emea: `
  <p>EMEA region load: same skeleton as APAC but the source is the London API, so extraction is paginated and the whole run is wrapped in a <code>tenacity</code> retry. Runs at 02:30 UTC.</p>
  <pre><code class="language-python">emea = make_load_dag(region=<span class="s2">"emea"</span>, schedule=<span class="s2">"30 2 * * *"</span>)

<span class="nd">@retry</span>(stop=stop_after_attempt(<span class="nu">5</span>), wait=wait_exponential(min=<span class="nu">10</span>, max=<span class="nu">120</span>))
<span class="k">def</span> <span class="fn">fetch_page</span>(page: <span class="ty">int</span>) -&gt; <span class="ty">list</span>[<span class="ty">dict</span>]:
    <span class="k">return</span> httpx.get(<span class="s2">f"{LONDON_API}/records?page={page}"</span>).json()[<span class="s2">"rows"</span>]</code></pre>`,

  manual: `
  <p>Triggered by hand when a region misses its automated window — typically a re-run after a source incident. The upload form lives in the Pipeline Status app; this page documents the checklist.</p>
  <ul><li><input type="checkbox"><p>Confirm the source extract exists for the missed date</p></li></ul>
  <ul><li><input type="checkbox"><p>Upload via the Pipeline Status app (signed URL)</p></li></ul>
  <ul><li><input type="checkbox"><p>Trigger <code>manual_uploads</code> DAG with the run date</p></li></ul>
  <ul><li><input type="checkbox"><p>Reconcile row counts against the source report</p></li></ul>`,

  vars: `
  <p>Airflow Variables and Pools shared across the load DAGs. Values live in the metadata DB — never hardcode them in a DAG file.</p>
  <h2>Variables</h2>
  <table>
    <thead><tr><th>Key</th><th>Used by</th><th>Description</th></tr></thead>
    <tbody>
      <tr><td><code>raw_bucket</code></td><td>all loads</td><td>GCS bucket for landed extracts</td></tr>
      <tr><td><code>source_api_token</code></td><td>EMEA</td><td>London API secret reference</td></tr>
      <tr><td><code>bq_dataset_prefix</code></td><td>all loads</td><td>Dataset namespace, e.g. <code>pbfe_</code></td></tr>
    </tbody>
  </table>
  <h2>Pools</h2>
  <table>
    <thead><tr><th>Pool</th><th>Slots</th><th>Purpose</th></tr></thead>
    <tbody>
      <tr><td><code>bq_load_pool</code></td><td>4</td><td>Cap concurrent Big Query load jobs</td></tr>
      <tr><td><code>source_api_pool</code></td><td>2</td><td>Stay under the London API rate limit</td></tr>
    </tbody>
  </table>`,

  dep: `
  <p>Which DAG waits on which. External task sensors keep the chain honest — nothing loads before its upstream region lands.</p>
  <h2>Nightly chain</h2>
  <ul>
    <li><b>APAC LOADS</b> (01:30) &rarr; <b>EMEA LOADS</b> waits on <code>apac_loads.load_bq</code> only for the shared reference tables</li>
    <li><b>EMEA LOADS</b> (02:30) &rarr; <b>bq_partitions</b> rebuilds the partition meta right after</li>
    <li><b>MANUAL UPLOADS</b> — standalone, no sensors</li>
  </ul>
  <div class="callout callout-info" data-callout-type="info"><b>Sensor settings.</b> <code>timeout=3600</code>, <code>poke_interval=120</code>, <code>mode=reschedule</code> so long waits don't hold a worker slot.</div>`,

  refs: `
  <p>Curated links and house rules for Airflow work on this team.</p>
  <h2>House rules</h2>
  <ul><li data-checked="true"><input type="checkbox" checked><p>Idempotent tasks — every load is a full refresh or a partition overwrite</p></li></ul>
  <ul><li data-checked="true"><input type="checkbox" checked><p>No business logic inside DAGs — SQL lives in Big Query, DAGs only orchestrate</p></li></ul>
  <ul><li><input type="checkbox"><p>Every DAG page in this wiki gets a runbook paragraph</p></li></ul>
  <h2>Reading</h2>
  <ul>
    <li>Airflow best practices — scheduling &amp; sensors (official docs)</li>
    <li>Team postmortem: 2024-11 EMEA backfill incident</li>
    <li>Big Query naming standards — see <button class="link-chip" data-page="bqarch" style="vertical-align:middle"><span class="msr">description</span>Big Query Architecture</button></li>
  </ul>`,

  bqarch: `
  <p>The warehouse side of the pipelines: how landed raw data becomes modeled datasets tables in Big Query.</p>
  <h2>Layers</h2>
  <table>
    <thead><tr><th>Layer</th><th>Dataset</th><th>Pattern</th></tr></thead>
    <tbody>
      <tr><td>Raw</td><td><code>pbfe_raw</code></td><td>External tables over landed files</td></tr>
      <tr><td>Staging</td><td><code>pbfe_stg</code></td><td>Clean + dedupe, partition by date</td></tr>
      <tr><td>Modeled</td><td><code>pbfe_mart</code></td><td>Star schema for BI tools</td></tr>
    </tbody>
  </table>
  <div class="callout callout-info" data-callout-type="info"><b>Naming.</b> <code>&lt;layer&gt;_&lt;region&gt;_&lt;entity&gt;</code> everywhere — e.g. <code>stg_apac_orders</code>. Partition every table by <code>_loaded_date</code>.</div>`,

  bqsp: `
  <p>Stored procedures that the load DAGs call after landing files. They live in the <code>pbfe_proc</code> dataset and are versioned in git — never edit them from the console.</p>
  <pre><code class="language-sql"><span class="k">CREATE OR REPLACE PROCEDURE</span> pbfe_proc.load_region(
    IN region <span class="ty">STRING</span>, IN run_date <span class="ty">DATE</span>)
<span class="k">BEGIN</span>
  <span class="k">MERGE</span> pbfe_stg.orders t
  <span class="k">USING</span> (
    <span class="k">SELECT</span> * <span class="k">FROM</span> pbfe_raw.<span class="fn">_raw_files</span>
    <span class="k">WHERE</span> region = region <span class="k">AND</span> _loaded_date = run_date
  ) s
  <span class="k">ON</span> t.order_id = s.order_id
  <span class="k">WHEN MATCHED THEN UPDATE SET</span> t.status = s.status
  <span class="k">WHEN NOT MATCHED THEN INSERT</span> (order_id, status, _loaded_date)
  <span class="k">VALUES</span> (s.order_id, s.status, run_date);
<span class="k">END</span>;</code></pre>
  <div class="callout callout-tip" data-callout-type="tip"><b>MERGE over delete+insert.</b> It keeps the partition intact, so incremental BI extracts don't see an empty window mid-run.</div>`,

  /* ---------- Resume workspace ---------- */
  rver: `
  <p>One row per resume version — what changed, where it was sent, and what came back. The bullet-point library feeds every version.</p>
  <table>
    <thead><tr><th>Version</th><th>Date</th><th>Changes</th><th>Outcome</th></tr></thead>
    <tbody>
      <tr><td>v4 &mdash; DE focused</td><td>Dec 1, 2025</td><td>Leaded with Airflow + Big Query projects</td><td><span class="st st-revisit">In use</span></td></tr>
      <tr><td>v3</td><td>Oct 12, 2025</td><td>Cut to one page, quantified every bullet</td><td><span class="st st-solved">2 callbacks</span></td></tr>
      <tr><td>v2</td><td>Sep 3, 2025</td><td>Swapped objective for a summary line</td><td><span class="st st-new">Sent 9</span></td></tr>
      <tr><td>v1</td><td>Aug 20, 2025</td><td>First draft</td><td><span class="st st-new">Archive</span></td></tr>
    </tbody>
  </table>
  <div class="callout callout-tip" data-callout-type="tip"><b>Rule.</b> Never edit an old version inline — duplicate the row, bump the number, and link the PDF so the sent copy stays byte-identical.</div>`,

  rbul: `
  <p>Reusable bullet points, grouped by competency. Each one follows the <b>verb + what + number</b> pattern.</p>
  <h2>Data engineering</h2>
  <ul><li><input type="checkbox"><p>Built 14 Airflow DAGs moving 40M rows/day between 6 sources and Big Query</p></li></ul>
  <ul><li><input type="checkbox"><p>Cut pipeline runtime 38% by batching loads and right-sizing the scheduler</p></li></ul>
  <ul><li><input type="checkbox"><p>Designed partition + clustering layout that reduced query cost 5&times;</p></li></ul>
  <h2>Platform</h2>
  <ul><li><input type="checkbox"><p>Containerized 6 services, shrinking onboarding from a week to a day</p></li></ul>
  <ul><li><input type="checkbox"><p>Added CI gates (lint, tests, migrations) catching 90% of pre-prod defects</p></li></ul>
  <h2>Collaboration</h2>
  <ul><li><input type="checkbox"><p>Wrote the team runbook now used across 3 on-call rotations</p></li></ul>`,

  rproj: `
  <p>The three projects that carry the resume. Each needs a one-line pitch, a number, and a link.</p>
  <h2>PBFE pipelines</h2>
  <ul><li>Pitch: re-platformed 14 regional loads onto Airflow + Big Query with full freshness guarantees.</li></ul>
  <h2>Loomy (this app)</h2>
  <ul><li>Pitch: multi-tenant notes platform — recursive page tree in SQL, sandboxed micro-apps, full-text search.</li></ul>
  <h2>Interview Q&amp;A trainer</h2>
  <ul><li>Pitch: spaced-repetition app with a 78% review completion rate over 3 months.</li></ul>`,

  /* ---------- Work Related workspace ---------- */
  wsprint: `
  <p>Sprint 42 (Nov 24 &ndash; Dec 5). Goal: ship the partition meta rebuild and the on-call rotation handbook.</p>
  <h2>Committed</h2>
  <table>
    <thead><tr><th>Item</th><th>Owner</th><th>Status</th></tr></thead>
    <tbody>
      <tr><td>Partition meta rebuild on bq_partitions</td><td>me</td><td><span class="st st-solved">Done</span></td></tr>
      <tr><td>Manual upload runbook</td><td>me</td><td><span class="st st-progress">In review</span></td></tr>
      <tr><td>EMEA backfill automation</td><td>team</td><td><span class="st st-new">Next sprint</span></td></tr>
    </tbody>
  </table>
  <h2>Child pages</h2>
  <div class="pagecards">
    <button class="pcard" data-page="wretro"><span class="msr pi ic-file">description</span><span class="pt"><b>Sprint 42 Retro</b><small>What went well / what to change</small></span><span class="msr go">chevron_right</span></button>
  </div>`,

  wretro: `
  <p>Kept short on purpose — three columns, one action each.</p>
  <h2>Went well</h2>
  <ul><li>Partition rebuild shipped with zero dashboard downtime.</li></ul>
  <h2>Needs work</h2>
  <ul><li>On-call handover relies on tribal knowledge — the playbook page is the fix.</li></ul>
  <h2>Actions</h2>
  <ul><li><input type="checkbox"><p>Finish the on-call playbook before the next rotation (Dec 12)</p></li></ul>
  <ul><li><input type="checkbox"><p>Add the manual-upload checklist to the Pipeline Status app</p></li></ul>`,

  wmeet: `
  <p>Running log of standups and syncs worth remembering. Newest first, one line per decision.</p>
  <table>
    <thead><tr><th>Date</th><th>Meeting</th><th>Decision</th></tr></thead>
    <tbody>
      <tr><td>Dec 5</td><td>Data eng sync</td><td>Keep region DAGs separate; shared base only</td></tr>
      <tr><td>Dec 2</td><td>1:1</td><td>Retro actions count as sprint work, not side work</td></tr>
      <tr><td>Nov 28</td><td>Incident review</td><td>EMEA late-extract paging goes to the primary, not the group</td></tr>
    </tbody>
  </table>`,

  woncall: `
  <p>Rotation handbook: severity ladder, first five minutes, and the escalation script. Written to be readable at 3 a.m.</p>
  <h2>First five minutes</h2>
  <pre><code class="language-bash"><span class="cm"># 1. which pipelines are failing right now</span>
airflow dags list-runs -d emea_loads --state failed --no-backfill

<span class="cm"># 2. is it the source or us?</span>
bq query --use_legacy_sql=<span class="k">false</span> <span class="s2">\\
  'SELECT _loaded_date, COUNT(*) FROM pbfe_raw._raw_files
   WHERE _loaded_date = CURRENT_DATE() GROUP BY 1'</span>

<span class="cm"># 3. page the source owner if counts are zero</span>
oncall page source-emea --reason <span class="s2">"no extract landed"</span></code></pre>
  <h2>Severity ladder</h2>
  <table>
    <thead><tr><th>Severity</th><th>Meaning</th><th>Response</th></tr></thead>
    <tbody>
      <tr><td>SEV-1</td><td>Freshness breach for any region</td><td>Page primary immediately</td></tr>
      <tr><td>SEV-2</td><td>One DAG failed, retry window open</td><td>Ack within 15 min</td></tr>
      <tr><td>SEV-3</td><td>Backfill / manual upload backlog</td><td>Next business day</td></tr>
    </tbody>
  </table>
  <div class="callout callout-error" data-callout-type="error"><b>Never</b> widen a retry window to "let it catch up" — it backs up the next region's load. Fix the source or trigger a manual upload.</div>`,

  wrel: `
  <p>The Tuesday release ritual. Every step has an owner and a link to the tool.</p>
  <ol>
    <li>Freeze merges at 10:00 (release captain).</li>
    <li>Run the deploy plan in the staging project — it is a copy of prod.</li>
    <li>Smoke test: trigger <code>apac_loads</code> for yesterday's date and diff row counts.</li>
    <li>Promote with the same image tag; migrations run as a pre-deploy hook.</li>
    <li>Post the release note in the channel with the tag and the rollback command.</li>
  </ol>
  <div class="callout callout-info" data-callout-type="info"><b>Rollback.</b> One command, same tag, previous migration — rehearse it in staging before every release, not after.</div>`,
};
