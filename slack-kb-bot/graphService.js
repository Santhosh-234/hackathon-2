const fs = require('fs');
const path = require('path');

/**
 * Service for loading and querying the knowledge graph
 */
class GraphService {
  constructor(graphPath) {
    this.graphPath = graphPath;
    this.graph = null;
    this.communities = {};
    this.communityLabels = {};
  }

  /**
   * Load graph from JSON file
   */
  load() {
    try {
      console.log(`Loading graph from ${this.graphPath}...`);
      const graphData = JSON.parse(fs.readFileSync(this.graphPath, 'utf-8'));

      this.graph = graphData;
      this.communities = graphData.communities || {};
      this.communityLabels = graphData.community_labels || {};

      const nodeCount = graphData.nodes?.length || 0;
      const edgeCount = graphData.links?.length || 0;
      const communityCount = Object.keys(this.communities).length;

      console.log(`Graph loaded: ${nodeCount} nodes, ${edgeCount} edges, ${communityCount} communities`);
      return true;
    } catch (error) {
      console.error('Error loading graph:', error);
      throw error;
    }
  }

  /**
   * Get graph summary for context
   */
  getSummary() {
    if (!this.graph) {
      throw new Error('Graph not loaded');
    }

    const nodeCount = this.graph.nodes?.length || 0;
    const edgeCount = this.graph.links?.length || 0;
    const communityCount = Object.keys(this.communities).length;

    let summary = `# ID-Verification-OpenKYC Knowledge Graph\n\n`;
    summary += `**Overview:** ${nodeCount} components, ${edgeCount} relationships, ${communityCount} architectural clusters\n\n`;

    // Add community structure
    summary += `## Architecture Clusters\n\n`;
    for (const [commId, label] of Object.entries(this.communityLabels)) {
      const nodeIds = this.communities[commId] || [];
      summary += `- **${label}** (${nodeIds.length} components)\n`;
    }

    // Add top god nodes (most connected)
    const nodesByDegree = this.graph.nodes
      .map(n => ({
        id: n.id,
        label: n.label || n.id,
        degree: this.graph.links.filter(l => l.source === n.id || l.target === n.id).length
      }))
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 10);

    summary += `\n## Core Components (Most Connected)\n\n`;
    nodesByDegree.forEach((n, i) => {
      summary += `${i + 1}. ${n.label} - ${n.degree} connections\n`;
    });

    return summary;
  }

  /**
   * Search for nodes matching a query
   */
  searchNodes(query, limit = 20) {
    if (!this.graph) {
      throw new Error('Graph not loaded');
    }

    const queryLower = query.toLowerCase();
    const terms = queryLower.split(/\s+/).filter(t => t.length > 2);

    // Score nodes by relevance
    const scored = this.graph.nodes.map(node => {
      const label = (node.label || node.id).toLowerCase();
      const sourceFile = (node.source_file || '').toLowerCase();

      let score = 0;
      terms.forEach(term => {
        if (label.includes(term)) score += 3;
        if (sourceFile.includes(term)) score += 1;
      });

      return { node, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

    return scored.map(item => item.node);
  }

  /**
   * Get neighbors of a node (BFS traversal)
   */
  getNeighbors(nodeId, depth = 2) {
    if (!this.graph) {
      throw new Error('Graph not loaded');
    }

    const visited = new Set();
    const queue = [{ id: nodeId, depth: 0 }];
    const subgraph = { nodes: [], edges: [] };

    while (queue.length > 0) {
      const { id, depth: currentDepth } = queue.shift();

      if (visited.has(id) || currentDepth > depth) {
        continue;
      }

      visited.add(id);

      // Add node
      const node = this.graph.nodes.find(n => n.id === id);
      if (node) {
        subgraph.nodes.push(node);
      }

      // Add neighbors
      if (currentDepth < depth) {
        this.graph.links.forEach(link => {
          if (link.source === id) {
            queue.push({ id: link.target, depth: currentDepth + 1 });
            subgraph.edges.push(link);
          } else if (link.target === id) {
            queue.push({ id: link.source, depth: currentDepth + 1 });
            subgraph.edges.push(link);
          }
        });
      }
    }

    return subgraph;
  }

  /**
   * Get community information
   */
  getCommunity(communityId) {
    if (!this.graph) {
      throw new Error('Graph not loaded');
    }

    const nodeIds = this.communities[communityId] || [];
    const label = this.communityLabels[communityId] || `Community ${communityId}`;

    const nodes = nodeIds
      .map(id => this.graph.nodes.find(n => n.id === id))
      .filter(n => n);

    return {
      id: communityId,
      label,
      nodeCount: nodes.length,
      nodes: nodes.slice(0, 50) // Limit to prevent context overflow
    };
  }

  /**
   * Detect if query is broad/high-level or specific
   */
  isBroadQuery(query) {
    if (!query || typeof query !== 'string') {
      return false;
    }
    const broadTerms = ['what is', 'about', 'overview', 'explain', 'describe', 'summary', 'purpose'];
    const queryLower = query.toLowerCase();
    return broadTerms.some(term => queryLower.includes(term));
  }

  /**
   * Build context for Claude from query
   */
  buildContext(query) {
    const isBroad = this.isBroadQuery(query);

    // For broad queries, provide high-level summary only
    if (isBroad) {
      let context = `# Codebase Overview\n\n`;
      context += `This is the ID-Verification-OpenKYC system - an identity verification platform.\n\n`;

      context += `## Architecture (${Object.keys(this.communityLabels).length} main modules)\n\n`;

      // Group by high-level categories
      const categories = {
        'Backend': ['API Service Layer', 'Moderator Controller', 'Firebase Integration', 'Function Entry Points'],
        'Frontend': ['Admin App Main', 'User App Main', 'Admin UI Components', 'Widget System'],
        'Infrastructure': ['Canvas Rendering Core', 'WebAssembly Workers', 'Service Worker Cache'],
        'Features': ['Biometric Flow Visuals', 'Admin Branding Assets', 'UI Background Assets']
      };

      Object.entries(categories).forEach(([category, modules]) => {
        const matching = Object.entries(this.communityLabels)
          .filter(([_, label]) => modules.includes(label));

        if (matching.length > 0) {
          context += `**${category}:**\n`;
          matching.forEach(([commId, label]) => {
            const nodeCount = this.communities[commId]?.length || 0;
            context += `- ${label} (${nodeCount} components)\n`;
          });
          context += '\n';
        }
      });

      return context;
    }

    // For specific queries, provide detailed context
    let context = `# Knowledge Graph Context\n\n`;

    // Search for relevant nodes
    const relevantNodes = this.searchNodes(query, 10);

    if (relevantNodes.length === 0) {
      context += `No specific components found matching "${query}". Try rephrasing or ask a broader question.\n`;
      return context;
    }

    context += `## Relevant Components\n\n`;

    // Only include nodes with meaningful labels (filter out minified code)
    const meaningfulNodes = relevantNodes.filter(node => {
      const label = node.label || node.id;
      // Filter out single-letter or heavily minified names
      return label.length > 2 && !/^[a-z]\(\)$/.test(label) && node.file_type !== 'code' || node.source_file?.includes('controller') || node.source_file?.includes('service');
    });

    meaningfulNodes.slice(0, 8).forEach(node => {
      const label = node.label || node.id;
      context += `### ${label}\n`;

      if (node.source_file) {
        context += `- Location: \`${node.source_file}\`\n`;
      }

      // Get immediate neighbors (only meaningful ones)
      const neighbors = this.graph.links
        .filter(l => l.source === node.id || l.target === node.id)
        .map(link => {
          const otherId = link.source === node.id ? link.target : link.source;
          return {
            node: this.graph.nodes.find(n => n.id === otherId),
            relation: link.relation
          };
        })
        .filter(n => n.node && n.node.label && n.node.label.length > 2)
        .slice(0, 4);

      if (neighbors.length > 0) {
        context += `- Connects to:\n`;
        neighbors.forEach(({ node: neighbor, relation }) => {
          context += `  - ${neighbor.label} (${relation})\n`;
        });
      }
      context += '\n';
    });

    return context;
  }
}

module.exports = GraphService;
